import { useContext, useMemo } from 'react'

import { useProjects } from '@/features/projects'
import { CourseOptions, useTasks } from '@/features/tasks'
import { normalize } from '@/lib/parse-capture'

import { type LinkRef, type LinkType } from './types'
import { type NotesData } from './useNotesData'
import { nameOf } from './wall'

export type Linkable = LinkRef & { label: string; sub: string }
/** Uma ligação que existe, ou uma tarefa nova com o que foi escrito. */
export type LinkOption = Linkable | { type: 'new'; label: string }

export const KIND: Record<LinkType, string> = {
  project: 'Projeto',
  task: 'Tarefa',
  note: 'Nota',
  course: 'Curso',
}

/** Tudo a que uma nota pode se ligar, dos espaços em uso. */
export function useLinkables({ notes, spaces }: Pick<NotesData, 'notes' | 'spaces'>): Linkable[] {
  const tasks = useTasks()
  const projects = useProjects()
  const courses = useContext(CourseOptions)
  return useMemo(() => {
    const here = (item: { workspace_id: string }) => spaces.has(item.workspace_id)
    const sub = (item: { workspace_id: string }) => spaces.get(item.workspace_id)?.name ?? ''
    return [
      ...(projects.data ?? [])
        .filter((p) => !p.archived_at && here(p))
        .map((p) => ({ type: 'project' as const, id: p.id, label: p.name, sub: sub(p) })),
      ...(tasks.data ?? [])
        .filter((t) => !t.deleted_at && !t.parent_id && !t.completed_at && here(t))
        .map((t) => ({ type: 'task' as const, id: t.id, label: t.title, sub: sub(t) })),
      ...courses
        .filter((c) => !c.archived && here(c))
        .map((c) => ({ type: 'course' as const, id: c.id, label: c.name, sub: sub(c) })),
      ...notes
        .filter((n) => !n.deleted_at)
        .map((n) => ({ type: 'note' as const, id: n.id, label: nameOf(n), sub: sub(n) })),
    ]
  }, [courses, notes, projects.data, spaces, tasks.data])
}

const SHOWN = 7

export function optionsFor(all: Linkable[], query: string, noteId: string): LinkOption[] {
  const wanted = normalize(query.trim())
  const found = all
    .filter((item) => !(item.type === 'note' && item.id === noteId))
    .filter((item) => !wanted || normalize(`${item.label} ${item.sub}`).includes(wanted))
    .slice(0, SHOWN)
  return wanted ? [...found, { type: 'new', label: query.trim() }] : found
}

export const optionId = (listId: string, index: number) => `${listId}-${index}`
