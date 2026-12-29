import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueRpc, queueUpdate } from '@/lib/sync/outbox'

import { type EntityLink, type LinkRef, type Note, type NoteFolder } from './types'

export const notesKey = ['notes'] as const
export const foldersKey = ['note_folders'] as const
export const linksKey = ['entity_links'] as const

/** Todas as notas, inclusive as da lixeira (a tela separa). */
export async function fetchNotes(): Promise<Note[]> {
  const { data, error } = await getSupabase()
    .from('notes')
    .select('*')
    .order('updated_at', { ascending: false })
  if (error) throw error
  return overlay('notes', data ?? [], (payload) => newNoteRow(payload as NewNote))
}

export async function fetchFolders(): Promise<NoteFolder[]> {
  const { data, error } = await getSupabase()
    .from('note_folders')
    .select('*')
    .is('deleted_at', null)
    .order('position')
  if (error) throw error
  return overlay('note_folders', data ?? [], (payload) => ({ position: 0, ...payload }))
}

export async function fetchLinks(): Promise<EntityLink[]> {
  const { data, error } = await getSupabase().from('entity_links').select('*')
  if (error) throw error
  return data ?? []
}

export type NewNote = Pick<Note, 'id' | 'workspace_id'> &
  Partial<Pick<Note, 'title' | 'content' | 'folder_id' | 'tags' | 'favorite'>>

/** A nota completa como o banco a criaria (defaults das colunas). */
export function newNoteRow(note: NewNote): Note {
  const now = new Date().toISOString()
  return {
    user_id: '',
    title: '',
    content: '',
    folder_id: null,
    tags: [],
    favorite: false,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...note,
  }
}

export async function insertNote(note: NewNote): Promise<Note> {
  const row = await queueInsert('notes', note, note.title || 'Sem título')
  return { ...newNoteRow(note), ...(row as Partial<Note>) }
}

export type NotePatch = Partial<
  Pick<Note, 'title' | 'content' | 'folder_id' | 'workspace_id' | 'tags' | 'favorite' | 'deleted_at'>
>

export async function patchNote(id: string, patch: NotePatch): Promise<Note> {
  return (await queueUpdate('notes', id, patch)) as Note
}

/** Grava o conjunto inteiro de vínculos da nota: chamadas seguidas viram uma só na fila. */
export async function syncNoteLinks(noteId: string, links: LinkRef[]): Promise<void> {
  await queueRpc('sync_note_links', { p_note_id: noteId, p_links: links }, 'Vínculos da nota', noteId)
}

export type NewFolder = Pick<NoteFolder, 'id' | 'workspace_id' | 'name'> &
  Partial<Pick<NoteFolder, 'position'>>

export async function insertFolder(folder: NewFolder): Promise<NoteFolder> {
  return (await queueInsert('note_folders', folder)) as NoteFolder
}

export type FolderPatch = Partial<Pick<NoteFolder, 'name' | 'position' | 'deleted_at'>>

export async function patchFolder(id: string, patch: FolderPatch): Promise<NoteFolder> {
  return (await queueUpdate('note_folders', id, patch)) as NoteFolder
}
