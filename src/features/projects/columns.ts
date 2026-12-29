import { type Task, type TaskStatus } from '@/features/tasks'

/** Colunas do quadro: o status da tarefa é a coluna. `short` é o nome nas abas e nos botões. */
export const COLUMNS: { status: TaskStatus; name: string; short: string; empty: string }[] = [
  { status: 'todo', name: 'A fazer', short: 'A fazer', empty: 'Nada esperando.' },
  { status: 'doing', name: 'Em andamento', short: 'Andamento', empty: 'Nada em andamento.' },
  { status: 'review', name: 'Em revisão', short: 'Revisão', empty: 'Nada para revisar.' },
  { status: 'done', name: 'Feito', short: 'Feito', empty: 'O que você concluir aparece aqui.' },
]
export const STATUSES = COLUMNS.map((c) => c.status)
export const columnOf = (status: TaskStatus) =>
  COLUMNS.find((c) => c.status === status) ?? (COLUMNS[0] as (typeof COLUMNS)[number])

export type Columns = Record<TaskStatus, Task[]>

/** As tarefas em cada coluna: na ordem do quadro e, em Feito, a mais recente primeiro. */
export function columnsOf(tasks: Task[]): Columns {
  const columns: Columns = { todo: [], doing: [], review: [], done: [] }
  for (const task of tasks) (columns[task.status as TaskStatus] ?? columns.todo).push(task)
  const byPlace = (a: Task, b: Task) => a.position - b.position || a.created_at.localeCompare(b.created_at)
  columns.todo.sort(byPlace)
  columns.doing.sort(byPlace)
  columns.review.sort(byPlace)
  columns.done.sort(
    (a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '') || a.position - b.position,
  )
  return columns
}

export type Marked = 'all' | 'none' | (string & {})

/** O quadro de um marco só, das tarefas sem marco ou de tudo. Marco excluído conta como sem marco. */
export function tasksIn(tasks: Task[], marked: Marked, milestoneIds: ReadonlySet<string>): Task[] {
  if (marked === 'all') return tasks
  if (marked === 'none') return tasks.filter((t) => !t.milestone_id || !milestoneIds.has(t.milestone_id))
  return tasks.filter((t) => t.milestone_id === marked)
}

/** O vão de "Em andamento": "Cabe mais 1", "Cabem mais 2", "Cabem 3 aqui". Sem limite ou cheio, nada. */
export function roomText(limit: number | null, doing: number): string | null {
  if (!limit || doing >= limit) return null
  if (doing === 0) return limit === 1 ? 'Cabe 1 aqui' : `Cabem ${limit} aqui`
  const room = limit - doing
  return room === 1 ? 'Cabe mais 1' : `Cabem mais ${room}`
}

/** Passar do limite não bloqueia: só avisa. */
export const overLimit = (limit: number | null, doing: number) => limit !== null && doing > limit

/** A última tarefa aberta de um marco ainda aberto: concluir esta deixa o marco pronto. */
export function isLastOf(task: Task, tasks: Task[]): boolean {
  if (!task.milestone_id || task.completed_at) return false
  return !tasks.some((t) => t.id !== task.id && t.milestone_id === task.milestone_id && !t.completed_at)
}
