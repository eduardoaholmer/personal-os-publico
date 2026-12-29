import { type Tables } from '@/lib/database.types'

export type Note = Tables<'notes'>
export type NoteFolder = Tables<'note_folders'>
export type EntityLink = Tables<'entity_links'>

export type LinkType = 'task' | 'project' | 'note' | 'course'
export type LinkRef = { type: LinkType; id: string }

/** Como a nota aparece em "Mencionada em" de outra tela. */
export type NoteMention = { id: string; title: string }
