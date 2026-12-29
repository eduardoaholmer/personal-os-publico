import { Sheet } from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import { colorOf, useActiveWorkspaces } from '@/features/workspaces'
import { useNow } from '@/lib/useNow'

import { useTasks } from '../hooks'
import { type ProjectOption } from '../types'
import { TaskDetails } from './TaskDetails'

type Props = {
  taskId: string | null
  onClose: () => void
  projects?: ProjectOption[]
}

/** Detalhes da tarefa num painel modal, para telas fora de Tarefas (ex.: Kanban). */
export function TaskDetailsDialog({ taskId, onClose, projects }: Props) {
  const tasks = useTasks()
  const timeZone = useTimeZone()
  const now = useNow()
  const { active } = useActiveWorkspaces()
  const task = taskId ? tasks.data?.find((t) => t.id === taskId && !t.deleted_at) : undefined
  const subtasks = task
    ? (tasks.data ?? [])
        .filter((t) => t.parent_id === task.id && !t.deleted_at)
        .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    : []

  return (
    <Sheet low open={Boolean(task)} onClose={onClose} label="Detalhes da tarefa">
      <div className="flex min-h-0 w-full flex-1 flex-col rounded-t-[26px] glass-strong md:rounded-widget">
        {task ? (
          <TaskDetails
            key={task.id}
            task={task}
            subtasks={subtasks}
            workspaces={active.map((w) => ({ id: w.id, name: w.name, dotClass: colorOf(w.color).dot }))}
            projects={projects}
            timeZone={timeZone}
            now={now}
            onClose={onClose}
          />
        ) : null}
      </div>
    </Sheet>
  )
}
