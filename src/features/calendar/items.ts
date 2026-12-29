import { type Milestone, type Project } from '@/features/projects'
import { dueDay, type Task } from '@/features/tasks'
import { addDays, zonedToUtc } from '@/lib/dates'

import { occurrencesTouching } from './series'
import { type CalendarEvent, type GoogleEvent } from './types'
import { type Span } from './week'

/** Tarefa com horário ocupa meia hora na grade (e no Google). */
export const TASK_MINUTES = 30

type Base = { key: string; title: string; workspaceId: string | null; done: boolean }

/** O evento com as datas da ocorrência e o dia em que ela começa (numa série, um item por dia). */
type EventItem = { kind: 'event'; event: CalendarEvent; occurrence: string }

/** Item com horário num dia: posição em minutos locais e instantes reais (ms). */
export type TimedItem = Base &
  Span & { startsAt: number; endsAt: number } & (
    EventItem | { kind: 'task'; task: Task } | { kind: 'google'; google: GoogleEvent }
  )

/** Item da faixa do topo: prazos (marcos e tarefas sem hora) e dia inteiro. */
export type DayChip = Base &
  (
    | { kind: 'milestone'; milestone: Milestone; projectName: string }
    | { kind: 'task'; task: Task }
    | EventItem
    | { kind: 'google'; google: GoogleEvent }
  )

export type DayItems = { day: string; timed: TimedItem[]; chips: DayChip[] }

export type Sources = {
  timeZone: string
  events: CalendarEvent[]
  tasks: Task[]
  milestones: Milestone[]
  projects: Project[]
  google: GoogleEvent[]
  /** Espaço ativo e dentro do filtro global. */
  inScope: (workspaceId: string) => boolean
  /** Eventos do Google não têm espaço: só aparecem em "Todos os espaços". */
  showGoogle: boolean
}

type Bounds = { from: number; to: number }

function boundsOf(day: string, timeZone: string): Bounds {
  return {
    from: zonedToUtc(day, '00:00', timeZone).getTime(),
    to: zonedToUtc(addDays(day, 1), '00:00', timeZone).getTime(),
  }
}

/** Pedaço de [início, fim) que cai no dia, em minutos desde a meia-noite local. */
function clip(startsAt: number, endsAt: number, bounds: Bounds): Span | null {
  const start = Math.max(startsAt, bounds.from)
  const end = Math.min(endsAt, bounds.to)
  if (end <= start) return null
  return { start: (start - bounds.from) / 60_000, end: (end - bounds.from) / 60_000 }
}

const CHIP_RANK: Record<DayChip['kind'], number> = { milestone: 0, task: 1, event: 2, google: 3 }

export function itemsForDay(day: string, s: Sources): DayItems {
  const bounds = boundsOf(day, s.timeZone)
  const timed: TimedItem[] = []
  const chips: DayChip[] = []

  for (const series of s.events) {
    if (series.deleted_at || !s.inScope(series.workspace_id)) continue
    for (const { day: occurrence, event } of occurrencesTouching(series, day, s.timeZone)) {
      const base = {
        key: series.recurrence ? `event:${series.id}:${occurrence}` : `event:${series.id}`,
        title: event.title,
        workspaceId: event.workspace_id,
        done: false,
        occurrence,
      }
      if (event.all_day) {
        if (event.starts_on && event.ends_on && event.starts_on <= day && day <= event.ends_on)
          chips.push({ ...base, kind: 'event', event })
        continue
      }
      if (!event.starts_at || !event.ends_at) continue
      const startsAt = Date.parse(event.starts_at)
      const endsAt = Date.parse(event.ends_at)
      const span = clip(startsAt, endsAt, bounds)
      if (span) timed.push({ ...base, ...span, startsAt, endsAt, kind: 'event', event })
    }
  }

  for (const task of s.tasks) {
    if (task.deleted_at || !task.due_at || !s.inScope(task.workspace_id)) continue
    const base = {
      key: `task:${task.id}`,
      title: task.title,
      workspaceId: task.workspace_id,
      done: task.completed_at !== null,
    }
    if (task.has_time) {
      const startsAt = Date.parse(task.due_at)
      const endsAt = startsAt + TASK_MINUTES * 60_000
      const span = clip(startsAt, endsAt, bounds)
      if (span) timed.push({ ...base, ...span, startsAt, endsAt, kind: 'task', task })
    } else if (dueDay(task, s.timeZone) === day) {
      chips.push({ ...base, kind: 'task', task })
    }
  }

  const projectById = new Map(s.projects.map((p) => [p.id, p]))
  for (const milestone of s.milestones) {
    const project = projectById.get(milestone.project_id)
    if (milestone.deleted_at || milestone.due_on !== day || !project || project.deleted_at) continue
    if (!s.inScope(project.workspace_id)) continue
    chips.push({
      key: `milestone:${milestone.id}`,
      title: milestone.name,
      workspaceId: project.workspace_id,
      done: milestone.completed_at !== null,
      kind: 'milestone',
      milestone,
      projectName: project.name,
    })
  }

  if (s.showGoogle) {
    for (const google of s.google) {
      const base = {
        key: `google:${google.calendarId}:${google.id}`,
        title: google.title,
        workspaceId: null,
        done: false,
      }
      if (google.allDay) {
        if (google.start <= day && day <= google.end) chips.push({ ...base, kind: 'google', google })
        continue
      }
      const startsAt = Date.parse(google.start)
      const endsAt = Date.parse(google.end)
      const span = clip(startsAt, endsAt, bounds)
      if (span) timed.push({ ...base, ...span, startsAt, endsAt, kind: 'google', google })
    }
  }

  timed.sort((a, b) => a.startsAt - b.startsAt || a.endsAt - b.endsAt)
  chips.sort((a, b) => CHIP_RANK[a.kind] - CHIP_RANK[b.kind] || a.title.localeCompare(b.title, 'pt-BR'))
  return { day, timed, chips }
}

/** "Sem horário": tarefas abertas sem prazo, sem subtarefas, na ordem da lista. */
export function unscheduledTasks(tasks: Task[], inScope: (workspaceId: string) => boolean): Task[] {
  return tasks
    .filter((t) => !t.deleted_at && !t.completed_at && !t.due_at && !t.parent_id && inScope(t.workspace_id))
    .sort((a, b) => a.position - b.position)
}

/** "Para encaixar": as atrasadas, da mais antiga à mais nova, e depois as que ainda não têm data. */
export function waitingTasks(
  tasks: Task[],
  inScope: (workspaceId: string) => boolean,
  today: string,
  timeZone: string,
): Task[] {
  const late = tasks
    .filter(
      (t) =>
        !t.deleted_at &&
        !t.completed_at &&
        !t.parent_id &&
        inScope(t.workspace_id) &&
        (dueDay(t, timeZone) ?? today) < today,
    )
    .sort((a, b) => Date.parse(a.due_at ?? '') - Date.parse(b.due_at ?? ''))
  return [...late, ...unscheduledTasks(tasks, inScope)]
}

/** Minutos do dia com evento marcado. O que se sobrepõe conta uma vez; tarefa com hora não conta. */
export function busyMinutes({ timed }: DayItems): number {
  let total = 0
  let until = 0
  for (const { start, end } of timed.filter((i) => i.kind !== 'task').sort((a, b) => a.start - b.start)) {
    total += Math.max(0, end - Math.max(start, until))
    until = Math.max(until, end)
  }
  return total
}
