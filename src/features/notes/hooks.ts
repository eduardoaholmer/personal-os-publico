import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { toast } from '@/components/ui'
import { usePendingSync } from '@/lib/sync/useSyncStatus'

import {
  fetchFolders,
  fetchLinks,
  fetchNotes,
  foldersKey,
  insertFolder,
  insertNote,
  linksKey,
  type FolderPatch,
  type NewFolder,
  type NewNote,
  notesKey,
  type NotePatch,
  patchFolder,
  patchNote,
  syncNoteLinks,
} from './api'
import { clearDraft, writeDraft } from './drafts'
import { extractLinks } from './links'
import { type EntityLink, type LinkType, type Note, type NoteFolder, type NoteMention } from './types'
import { isUntouched } from './wall'

export function useNotes() {
  return useQuery({ queryKey: notesKey, queryFn: fetchNotes })
}

export function useNoteFolders() {
  return useQuery({ queryKey: foldersKey, queryFn: fetchFolders })
}

export function useEntityLinks() {
  return useQuery({ queryKey: linksKey, queryFn: fetchLinks })
}

/** Notas (fora da lixeira) que citam este item: o "Mencionada em". */
export function useMentionsOf(type: LinkType, id: string | undefined): NoteMention[] {
  const notes = useNotes()
  const links = useEntityLinks()
  return useMemo(() => {
    if (!id) return []
    const byId = new Map((notes.data ?? []).map((n) => [n.id, n]))
    return (links.data ?? [])
      .filter((l) => l.target_type === type && l.target_id === id && l.source_type === 'note')
      .map((l) => byId.get(l.source_id))
      .filter((n): n is Note => Boolean(n && !n.deleted_at))
      .map((n) => ({ id: n.id, title: n.title || 'Sem título' }))
  }, [id, links.data, notes.data, type])
}

function emptyNote(note: NewNote): Note {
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

/** Escrever numa nota a leva para o começo do mural na hora, sem esperar o servidor. */
const editedNow = ({ title, content }: Partial<Pick<Note, 'title' | 'content'>>) =>
  title === undefined && content === undefined ? {} : { updated_at: new Date().toISOString() }

export function useNoteMutations() {
  const queryClient = useQueryClient()
  const setNotes = (updater: (notes: Note[]) => Note[]) =>
    queryClient.setQueryData<Note[]>(notesKey, (list = []) => updater(list))

  const create = useMutation({
    mutationKey: ['notes', 'create'],
    mutationFn: async (note: NewNote) => {
      const row = await insertNote(note)
      if (note.content) await syncNoteLinks(row.id, extractLinks(note.content))
      return row
    },
    onMutate: async (note) => {
      await queryClient.cancelQueries({ queryKey: notesKey })
      const previous = queryClient.getQueryData<Note[]>(notesKey)
      setNotes((list) => [emptyNote(note), ...list])
      return { previous }
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(notesKey, context.previous)
      toast({ message: 'Não deu para criar a anotação. Tente de novo.' })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notesKey })
      void queryClient.invalidateQueries({ queryKey: linksKey })
    },
  })

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: NotePatch }) => {
      const row = await patchNote(id, patch)
      // O texto mudou fora do editor (um item virou tarefa no mural): os vínculos vão junto.
      if (patch.content !== undefined) {
        await syncNoteLinks(id, extractLinks(patch.content))
        void queryClient.invalidateQueries({ queryKey: linksKey })
      }
      return row
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: notesKey })
      const previous = queryClient.getQueryData<Note[]>(notesKey)
      setNotes((list) => list.map((n) => (n.id === id ? { ...n, ...patch, ...editedNow(patch) } : n)))
      return { previous }
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(notesKey, context.previous)
      toast({ message: 'Não deu para salvar a anotação. Tente de novo.' })
    },
    onSuccess: (row) => setNotes((list) => list.map((n) => (n.id === row.id ? row : n))),
  })

  function trash(note: Note) {
    update.mutate({ id: note.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Foi para a lixeira.',
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: note.id, patch: { deleted_at: null } }),
      },
    })
  }

  function restore(note: Note) {
    update.mutate({ id: note.id, patch: { deleted_at: null } })
    toast({ message: 'De volta ao mural.' })
  }

  function star(note: Note) {
    update.mutate({ id: note.id, patch: { favorite: !note.favorite } })
    toast({ message: note.favorite ? 'Saiu das favoritas.' : 'Nas favoritas.' })
  }

  /** Nota aberta e deixada sem nada escrito não fica no mural. */
  const dropIfBlank = (id: string) => {
    const note = queryClient.getQueryData<Note[]>(notesKey)?.find((n) => n.id === id)
    if (note && !note.deleted_at && isUntouched(note))
      update.mutate({ id, patch: { deleted_at: new Date().toISOString() } })
  }

  return { create, update, trash, restore, star, dropIfBlank }
}

export function useFolderMutations() {
  const queryClient = useQueryClient()
  const setFolders = async (updater: (folders: NoteFolder[]) => NoteFolder[]) => {
    await queryClient.cancelQueries({ queryKey: foldersKey })
    const previous = queryClient.getQueryData<NoteFolder[]>(foldersKey)
    queryClient.setQueryData<NoteFolder[]>(foldersKey, (list = []) => updater(list))
    return { previous }
  }
  const onSettled = () => void queryClient.invalidateQueries({ queryKey: foldersKey })
  const undo = (context: { previous?: NoteFolder[] } | undefined, message: string) => {
    if (context?.previous) queryClient.setQueryData(foldersKey, context.previous)
    toast({ message })
  }

  const create = useMutation({
    mutationFn: (folder: NewFolder) => insertFolder(folder),
    onMutate: (folder) => {
      const now = new Date().toISOString()
      return setFolders((list) => [
        ...list,
        { user_id: '', position: 0, deleted_at: null, created_at: now, updated_at: now, ...folder },
      ])
    },
    onError: (_e, _v, context) => undo(context, 'Não deu para criar a pasta. Tente de novo.'),
    onSettled,
  })
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: FolderPatch }) => patchFolder(id, patch),
    onMutate: ({ id, patch }) =>
      setFolders((list) => list.map((folder) => (folder.id === id ? { ...folder, ...patch } : folder))),
    onError: (_e, _v, context) => undo(context, 'Não deu para mudar a pasta. Tente de novo.'),
    onSettled,
  })

  function rename(folder: NoteFolder, name: string) {
    if (name === folder.name) return
    update.mutate({ id: folder.id, patch: { name } })
    toast({
      message: 'Pasta renomeada.',
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: folder.id, patch: { name: folder.name } }),
      },
    })
  }

  /** As notas continuam apontando para ela: desfazer traz tudo de volta como estava. */
  function remove(folder: NoteFolder) {
    update.mutate({ id: folder.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Pasta apagada. As notas ficaram.',
      action: {
        label: 'Desfazer',
        onClick: () => {
          queryClient.setQueryData<NoteFolder[]>(foldersKey, (list = []) =>
            list.some((f) => f.id === folder.id) ? list : [...list, folder],
          )
          update.mutate({ id: folder.id, patch: { deleted_at: null } })
        },
      },
    })
  }

  return { create, rename, remove }
}

export type SaveState = 'idle' | 'local' | 'saving' | 'saved' | 'error'

/**
 * Autosave da nota aberta. Cada mudança vai na hora para o rascunho do aparelho e, depois
 * de uma pausa curta, para o servidor (em ordem, uma gravação por vez). Os vínculos do
 * texto são espelhados em entity_links a cada gravação do conteúdo. Use um por nota
 * (o editor é montado com key = id da nota).
 */
export function useNoteAutosave(note: Note | undefined, delay = 700) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const current = useRef<{ title: string; content: string } | null>(
    note ? { title: note.title, content: note.content } : null,
  )
  const pending = useRef<NotePatch>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const noteId = note?.id

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    const id = noteId
    const patch = pending.current
    if (!id || Object.keys(patch).length === 0) return chain.current
    pending.current = {}
    const snapshot = current.current ? { ...current.current } : null
    chain.current = chain.current.then(async () => {
      // Sem conexão, a gravação entra na fila do aparelho e volta na hora com a versão local.
      setState('saving')
      try {
        const row = await patchNote(id, patch)
        if (patch.content !== undefined) {
          await syncNoteLinks(id, extractLinks(patch.content))
          void queryClient.invalidateQueries({ queryKey: linksKey })
        }
        queryClient.setQueryData<Note[]>(notesKey, (list = []) =>
          list.map((n) => (n.id === id ? { ...row, ...pending.current } : n)),
        )
        if (snapshot) clearDraft(id, snapshot)
        if (Object.keys(pending.current).length === 0) {
          setState('saved')
          setSavedAt(new Date())
        }
      } catch {
        pending.current = { ...patch, ...pending.current }
        setState('error')
      }
    })
    return chain.current
  }, [noteId, queryClient])

  /** Registra uma mudança: rascunho já, servidor em seguida. */
  const change = useCallback(
    (patch: { title?: string; content?: string }) => {
      if (!noteId || !current.current) return
      current.current = { ...current.current, ...patch }
      pending.current = { ...pending.current, ...patch }
      writeDraft(noteId, current.current)
      queryClient.setQueryData<Note[]>(notesKey, (list = []) =>
        list.map((n) => (n.id === noteId ? { ...n, ...patch, ...editedNow(patch) } : n)),
      )
      setState('local')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    },
    [delay, flush, noteId, queryClient],
  )

  // Ao sair da nota (o editor é montado por nota), grava o que faltou.
  useEffect(() => () => void flush(), [flush])

  // Ao esconder a aba, tenta gravar já; o rascunho cobre o caso de fechar no meio.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const onOnline = () => void flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('online', onOnline)
    }
  }, [flush])

  /** Reaplica um rascunho restaurado: entra como mudança pendente. */
  const adopt = useCallback(
    (draft: { title: string; content: string }) => {
      if (!noteId) return
      current.current = { ...draft }
      pending.current = { ...pending.current, title: draft.title, content: draft.content }
      setState('local')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), 50)
    },
    [flush, noteId],
  )

  // Gravou, mas ainda só no aparelho (sem conexão): "Salvo no aparelho" até a fila enviar.
  const onlyLocal = usePendingSync('notes', noteId)
  const shown: SaveState = state === 'saved' && onlyLocal ? 'local' : state
  return { state: shown, savedAt, change, flush, adopt, retry: flush }
}

/** Etiquetas em uso (fora da lixeira), por frequência. */
export function tagsOf(notes: Note[]): string[] {
  const count = new Map<string, number>()
  for (const n of notes) if (!n.deleted_at) for (const t of n.tags) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([t]) => t)
}

export type { EntityLink }
