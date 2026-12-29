import { useMemo } from 'react'

import { useNotes } from '@/features/notes'
import { useProjects } from '@/features/projects'
import { useTasks } from '@/features/tasks'
import { type WorkspaceContents, WorkspacesPage } from '@/features/workspaces'

type Item = { workspace_id: string; deleted_at: string | null }

/** Espaços com o que cada um tem dentro, contado dos outros módulos (as features não se importam). */
export function WorkspacesRoute() {
  const tasks = useTasks().data
  const projects = useProjects().data
  const notes = useNotes().data

  const contents = useMemo(() => {
    if (!tasks || !projects || !notes) return undefined
    const found: Record<string, WorkspaceContents> = {}
    const add = (items: Item[], key: keyof WorkspaceContents) => {
      for (const item of items) {
        if (item.deleted_at) continue
        const count = (found[item.workspace_id] ??= { tasks: 0, projects: 0, notes: 0 })
        count[key] += 1
      }
    }
    add(
      tasks.filter((task) => task.status !== 'done' && !task.parent_id),
      'tasks',
    )
    add(
      projects.filter((project) => !project.archived_at),
      'projects',
    )
    add(notes, 'notes')
    return found
  }, [tasks, projects, notes])

  return <WorkspacesPage contents={contents} />
}
