import { toast } from '@/components/ui'
import { type Task, type TaskStatus, useTaskMutations } from '@/features/tasks'

import { columnOf, isLastOf } from './columns'
import { type ProjectView } from './overview'
import { positionBetween } from './progress'

/** O que o quadro faz com uma tarefa: mover, concluir, reabrir e criar. Mudou de coluna, dá para desfazer. */
export function useBoardMoves({ project, tasks, milestones }: ProjectView, timeZone: string) {
  const { create, update, complete, reopen } = useTaskMutations()

  /** Concluir a última de um marco diz isso: é a hora de fechar o marco. */
  function done(task: Task) {
    const milestone = milestones.find((m) => m.id === task.milestone_id && !m.completed_at)
    complete(task, timeZone, {
      message: milestone && isLastOf(task, tasks) ? `Era a última de ${milestone.name}` : undefined,
    })
  }

  /** `list` é a coluna de destino, com ou sem a tarefa; `index`, o lugar dela sem contá-la. */
  function move(task: Task, status: TaskStatus, list: Task[], index?: number) {
    const others = list.filter((t) => t.id !== task.id)
    if (status === 'done') {
      if (!task.completed_at) done(task)
      return
    }
    const at = index ?? others.length
    const position = positionBetween(others[at - 1]?.position, others[at]?.position)
    if (task.status === status && task.position === position) return
    update.mutate(
      { id: task.id, patch: { status, position, completed_at: null } },
      { onError: () => toast({ message: 'Não deu para mover a tarefa. Tente de novo.' }) },
    )
    if (task.status === status) return
    const before = { status: task.status, position: task.position, completed_at: task.completed_at }
    toast({
      message: `Foi para ${columnOf(status).name}`,
      detail: task.title,
      action: { label: 'Desfazer', onClick: () => update.mutate({ id: task.id, patch: before }) },
    })
  }

  /** A nova entra no topo de "A fazer", já no marco escolhido. */
  function add(title: string, milestoneId: string | null) {
    const waiting = tasks.filter((t) => t.status === 'todo').map((t) => t.position)
    create.mutate({
      id: crypto.randomUUID(),
      workspace_id: project.workspace_id,
      project_id: project.id,
      ...(milestoneId ? { milestone_id: milestoneId } : {}),
      title,
      status: 'todo',
      position: positionBetween(undefined, waiting.length ? Math.min(...waiting) : undefined),
    })
  }

  /** Uma subtarefa se marca no próprio cartão, sem aviso. */
  const tick = (part: Task, checked: boolean) =>
    checked ? complete(part, timeZone, { silent: true }) : reopen(part)

  return { move, done, reopen, add, tick }
}

export type BoardMoves = ReturnType<typeof useBoardMoves>
