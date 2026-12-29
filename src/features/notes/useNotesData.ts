import { useMemo } from 'react'

import { useTimeZone } from '@/features/profile'
import { useTaskFinder } from '@/features/tasks'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { localDateKey } from '@/lib/dates'
import { useNow } from '@/lib/useNow'

import { useNoteFolders, useNotes } from './hooks'
import { extractLinks } from './links'
import { type Note, type NoteFolder } from './types'
import { byRecent, type Clock, type FindTask } from './wall'

export type Space = { id: string; name: string; dotClass: string; css: string }

export type NotesData = {
  spaces: Map<string, Space>
  folders: Map<string, NoteFolder>
  /** De todos os espaços, a mexida por último primeiro. */
  notes: Note[]
  find: FindTask
  clock: Clock
  /** "Reuniões" ou, sem pasta, "Trabalho". */
  homeOf: (note: Note) => string
}

/** O que o mural e a página da nota têm em comum: notas, pastas, espaços e as tarefas dos itens. */
export function useNotesData() {
  const notesQuery = useNotes()
  const foldersQuery = useNoteFolders()
  const workspaces = useActiveWorkspaces()
  const { workspace: filtered, matches } = useWorkspaceFilter()
  const timeZone = useTimeZone()
  const now = useNow()

  const clock: Clock = useMemo(() => ({ now, today: localDateKey(now, timeZone), timeZone }), [now, timeZone])
  const spaces = useMemo(
    () =>
      new Map<string, Space>(
        workspaces.active.map((w) => {
          const { dot, css } = colorOf(w.color)
          return [w.id, { id: w.id, name: w.name, dotClass: dot, css }]
        }),
      ),
    [workspaces.active],
  )
  const notes = useMemo(
    () => (notesQuery.data ?? []).filter((n) => spaces.has(n.workspace_id)).sort(byRecent),
    [notesQuery.data, spaces],
  )
  const folders = useMemo(
    () =>
      new Map(
        (foldersQuery.data ?? [])
          .filter((f) => !f.deleted_at && spaces.has(f.workspace_id))
          .sort((a, b) => a.position - b.position)
          .map((f) => [f.id, f]),
      ),
    [foldersQuery.data, spaces],
  )
  const cited = useMemo(
    () =>
      notes
        .filter((n) => !n.deleted_at)
        .flatMap((n) => extractLinks(n.content).flatMap((link) => (link.type === 'task' ? [link.id] : []))),
    [notes],
  )
  const find = useTaskFinder(cited)

  const failed = (notesQuery.isError && !notesQuery.data) || workspaces.isError
  const data: NotesData = {
    spaces,
    folders,
    notes,
    find,
    clock,
    homeOf: (note) =>
      (note.folder_id && folders.get(note.folder_id)?.name) || (spaces.get(note.workspace_id)?.name ?? ''),
  }
  return {
    ...data,
    failed,
    loading: !failed && ((notesQuery.isPending && !notesQuery.data) || workspaces.isPending),
    matches,
    /** O espaço do filtro em uso, ou o primeiro: onde nasce o que é novo. */
    homeSpace: filtered?.id ?? workspaces.active[0]?.id,
    retry: () => {
      void notesQuery.refetch()
      void foldersQuery.refetch()
      void workspaces.refetch()
    },
  }
}
