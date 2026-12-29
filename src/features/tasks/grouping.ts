import {
  addDays,
  daysBetween,
  localDateKey,
  localTime,
  relativeDayLabel,
  shortDate,
  weekdayName,
  zonedToUtc,
} from '@/lib/dates'

import { type Task, type TaskFilters, type TaskPriority, type TaskStatus } from './types'

export type DueGroupId = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none'

/**
 * Dia do prazo. Com hora: o dia local no fuso do perfil. Sem hora: a data guardada
 * (00:00 UTC), que não muda com o fuso.
 */
export function dueDay(task: Pick<Task, 'due_at' | 'has_time'>, timeZone: string): string | null {
  if (!task.due_at) return null
  const date = new Date(task.due_at)
  return task.has_time ? localDateKey(date, timeZone) : date.toISOString().slice(0, 10)
}

export function groupOf(
  task: Pick<Task, 'due_at' | 'has_time'>,
  today: string,
  timeZone: string,
): DueGroupId {
  const day = dueDay(task, timeZone)
  if (!day) return 'none'
  const diff = daysBetween(today, day)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  if (diff <= 7) return 'week'
  return 'later'
}

/** Com hora e o horário já passou (mesmo que ainda seja hoje). */
export function isLate(
  task: Pick<Task, 'due_at' | 'has_time' | 'completed_at'>,
  now: Date,
  timeZone: string,
) {
  if (!task.due_at || task.completed_at) return false
  if (task.has_time) return new Date(task.due_at).getTime() < now.getTime()
  const day = dueDay(task, timeZone)
  return day !== null && day < localDateKey(now, timeZone)
}

/**
 * O prazo noutro dia, com o mesmo horário. Sem dia, sai também o que depende do prazo. Com `now`, um
 * horário que nesse dia já passou sai: senão a tarefa continuaria atrasada.
 */
export function movedTo(
  task: Pick<Task, 'due_at' | 'has_time' | 'recurrence' | 'remind_before' | 'remind_before_2'>,
  day: string | null,
  timeZone: string,
  now?: Date,
) {
  if (!day)
    return {
      due_at: null,
      has_time: false,
      ...(task.recurrence ? { recurrence: null } : {}),
      ...(typeof task.remind_before === 'number' ? { remind_before: null } : {}),
      ...(typeof task.remind_before_2 === 'number' ? { remind_before_2: null } : {}),
    }
  if (!task.has_time || !task.due_at) return { due_at: `${day}T00:00:00.000Z`, has_time: false }
  const at = zonedToUtc(day, localTime(new Date(task.due_at), timeZone), timeZone)
  if (now && at <= now) return { due_at: `${day}T00:00:00.000Z`, has_time: false }
  return { due_at: at.toISOString(), has_time: true }
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 }

function dueSortValue(task: Task): number {
  return task.due_at ? new Date(task.due_at).getTime() : Number.POSITIVE_INFINITY
}

/** Prioridade, depois prazo, depois a ordem manual. */
export function compareTasks(a: Task, b: Task): number {
  return (
    PRIORITY_RANK[a.priority as TaskPriority] - PRIORITY_RANK[b.priority as TaskPriority] ||
    dueSortValue(a) - dueSortValue(b) ||
    a.position - b.position ||
    a.created_at.localeCompare(b.created_at)
  )
}

export type TaskGroup = {
  /** O dia, nos grupos de um dia só; senão, o nome do grupo. */
  id: string
  kind: 'overdue' | 'today' | 'day' | 'later' | 'none'
  title: string
  /** A data do dia, ou quantas são. */
  note: string
  items: Task[]
}

const byDue = (a: Task, b: Task) => dueSortValue(a) - dueSortValue(b) || compareTasks(a, b)
/** Feitas: a mais recente primeiro. */
const byDone = (a: Task, b: Task) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')
/** Sem data: a que espera há mais tempo primeiro. */
const byAge = (a: Task, b: Task) => a.created_at.localeCompare(b.created_at) || a.position - b.position

/**
 * A lista na ordem dos dias, no fuso do perfil: Atrasadas, Hoje, um grupo por dia até daqui a uma
 * semana, Mais tarde e Sem data. As feitas hoje ficam no fim de Hoje, seja qual for o prazo delas.
 * Só tarefas de primeiro nível entram.
 */
export function groupTasks(tasks: Task[], now: Date, timeZone: string): TaskGroup[] {
  const today = localDateKey(now, timeZone)
  const top = tasks.filter((t) => !t.parent_id && !t.deleted_at)
  const open = top.filter((t) => !t.completed_at)
  const dueOn = (day: string) => open.filter((t) => dueDay(t, timeZone) === day).sort(compareTasks)
  const inGroup = (id: DueGroupId) => open.filter((t) => groupOf(t, today, timeZone) === id)

  const overdue = inGroup('overdue').sort(compareTasks)
  const later = inGroup('later').sort(byDue)
  const none = inGroup('none').sort(byAge)
  const day = (key: string, title: string): TaskGroup => ({
    id: key,
    kind: 'day',
    title,
    note: shortDate(key),
    items: dueOn(key),
  })
  return [
    {
      id: 'overdue',
      kind: 'overdue' as const,
      title: 'Atrasadas',
      note: `${overdue.length}`,
      items: overdue,
    },
    {
      ...day(today, 'Hoje'),
      kind: 'today' as const,
      items: [...dueOn(today), ...doneOn(top, today, timeZone)],
    },
    day(addDays(today, 1), 'Amanhã'),
    ...[2, 3, 4, 5, 6, 7].map((n) => day(addDays(today, n), weekdayName(addDays(today, n)))),
    { id: 'later', kind: 'later' as const, title: 'Mais tarde', note: `${later.length}`, items: later },
    { id: 'none', kind: 'none' as const, title: 'Sem data', note: `${none.length}`, items: none },
  ].filter((group) => group.items.length > 0)
}

/** As feitas num dia, da mais recente para a mais antiga. */
export function doneOn(tasks: Task[], day: string, timeZone: string): Task[] {
  return tasks
    .filter((t) => t.completed_at && localDateKey(new Date(t.completed_at), timeZone) === day)
    .sort(byDone)
}

/** Aplica os filtros de uma visualização. O de prazo só vale para as abertas. */
export function matchesFilters(task: Task, filters: TaskFilters, now: Date, timeZone: string): boolean {
  if (filters.workspace_id && task.workspace_id !== filters.workspace_id) return false
  if (filters.priority?.length && !filters.priority.includes(task.priority as TaskPriority)) return false
  if (filters.status?.length && !filters.status.includes(task.status as TaskStatus)) return false
  if (filters.due && !task.completed_at) {
    const group = groupOf(task, localDateKey(now, timeZone), timeZone)
    if (filters.due === 'overdue' && group !== 'overdue') return false
    if (filters.due === 'today' && group !== 'today') return false
    if (filters.due === 'focus' && group !== 'overdue' && group !== 'today') return false
    if (filters.due === 'none' && group !== 'none') return false
  }
  return true
}

/** "Hoje", "Amanhã 10:00", "Seg, 21" ou "Sem data". */
export function dueLabel(task: Pick<Task, 'due_at' | 'has_time'>, today: string, timeZone: string): string {
  const day = dueDay(task, timeZone)
  if (!day || !task.due_at) return 'Sem data'
  const label = relativeDayLabel(day, today)
  return task.has_time ? `${label} ${localTime(new Date(task.due_at), timeZone)}` : label
}
