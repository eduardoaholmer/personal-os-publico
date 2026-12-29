import { type Task } from '@/features/tasks'

import { type Milestone } from './types'

export type ProjectProgress = {
  /** 0 a 100. */
  percent: number
  /** De onde veio o número. */
  basis: 'milestones' | 'tasks' | 'none'
  milestones: { done: number; total: number }
  tasks: { done: number; total: number }
  /** O primeiro marco ainda aberto, pela data. */
  next?: Milestone
}

const dayOf = (m: Milestone) => m.due_on ?? m.completed_at?.slice(0, 10) ?? '9999'

/** Os marcos como aparecem em toda tela: feitos primeiro, depois os abertos pela data; sem data, no fim. */
export const sortMilestones = (milestones: Milestone[]): Milestone[] =>
  [...milestones].sort(
    (a, b) =>
      Number(!a.completed_at) - Number(!b.completed_at) ||
      dayOf(a).localeCompare(dayOf(b)) ||
      a.position - b.position,
  )

/**
 * Progresso real: marcos concluídos ou, sem marcos, tarefas concluídas. Subtarefas e
 * itens na lixeira não contam.
 */
export function projectProgress(projectId: string, milestones: Milestone[], tasks: Task[]): ProjectProgress {
  const ms = sortMilestones(milestones.filter((m) => m.project_id === projectId && !m.deleted_at))
  const ts = tasks.filter((t) => t.project_id === projectId && !t.deleted_at && !t.parent_id)
  const msDone = ms.filter((m) => m.completed_at).length
  const tsDone = ts.filter((t) => t.completed_at).length
  const basis = ms.length ? 'milestones' : ts.length ? 'tasks' : 'none'
  const percent =
    basis === 'milestones'
      ? Math.round((msDone / ms.length) * 100)
      : basis === 'tasks'
        ? Math.round((tsDone / ts.length) * 100)
        : 0
  return {
    percent,
    basis,
    milestones: { done: msDone, total: ms.length },
    tasks: { done: tsDone, total: ts.length },
    next: ms.find((m) => !m.completed_at),
  }
}

/** Posição entre dois vizinhos (ordem por números reais, sem renumerar a coluna). */
export function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return Date.now()
  if (before === undefined) return (after as number) - 1
  if (after === undefined) return before + 1
  return (before + after) / 2
}
