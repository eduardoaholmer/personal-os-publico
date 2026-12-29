import { addDays, daysBetween, localDateKey, localTime, zonedToUtc } from '@/lib/dates'

import { type EventFields, type EventPatch } from './api'
import { type CalendarEvent } from './types'

export type Draft = {
  title: string
  day: string
  allDay: boolean
  start: string
  end: string
  /** Quantos dias depois do começo acaba: 0 no mesmo dia, 1 na festa que passa da meia-noite. */
  span: number
  workspaceId: string
  location: string
  notes: string
  /** Minutos antes; null = sem lembrete. */
  remindBefore: number | null
  /** O segundo lembrete; só existe junto com o primeiro. */
  remindBefore2: number | null
  recurrence: string | null
  /** Último dia da série; vazio = sem fim. */
  until: string
  /** O curso, quando o evento é um bloco de estudo. */
  courseId: string | null
}

/** Com o que um evento novo já vem preenchido. */
export type Initial = {
  day: string
  /** Início, em minutos do dia. */
  minutes?: number
  /** Duração em minutos (padrão: uma hora). */
  duration?: number
  title?: string
  workspaceId?: string
  courseId?: string
}

const DAY = 24 * 60
const LAST_MINUTE = DAY - 1
const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function draftFrom(
  event: CalendarEvent | undefined,
  initial: Initial,
  timeZone: string,
  workspaceId: string,
): Draft {
  if (!event) {
    const start = initial.minutes ?? 9 * 60
    return {
      title: initial.title ?? '',
      day: initial.day,
      allDay: false,
      start: hhmm(start),
      end: hhmm(Math.min(start + (initial.duration ?? 60), LAST_MINUTE)),
      span: 0,
      workspaceId: initial.workspaceId ?? workspaceId,
      location: '',
      notes: '',
      remindBefore: null,
      remindBefore2: null,
      recurrence: null,
      until: '',
      courseId: initial.courseId ?? null,
    }
  }
  const base = {
    title: event.title,
    workspaceId: event.workspace_id,
    location: event.location,
    notes: event.notes,
    remindBefore: event.remind_before ?? null,
    remindBefore2: event.remind_before_2 ?? null,
    recurrence: event.recurrence ?? null,
    until: event.recurrence_until ?? '',
    courseId: event.course_id ?? null,
  }
  if (event.all_day || !event.starts_at || !event.ends_at)
    return {
      ...base,
      day: event.starts_on ?? initial.day,
      allDay: true,
      start: '09:00',
      end: '10:00',
      span: event.starts_on && event.ends_on ? daysBetween(event.starts_on, event.ends_on) : 0,
    }
  const starts = new Date(event.starts_at)
  const ends = new Date(event.ends_at)
  return {
    ...base,
    day: localDateKey(starts, timeZone),
    allDay: false,
    start: localTime(starts, timeZone),
    end: localTime(ends, timeZone),
    span: daysBetween(localDateKey(starts, timeZone), localDateKey(ends, timeZone)),
  }
}

export function fieldsOf(draft: Draft, timeZone: string): EventFields {
  const common = {
    title: draft.title.trim(),
    workspace_id: draft.workspaceId,
    location: draft.location.trim(),
    notes: draft.notes,
    remind_before: draft.remindBefore,
    remind_before_2: draft.remindBefore2,
    recurrence: draft.recurrence,
    recurrence_until: (draft.recurrence && draft.until) || null,
    course_id: draft.courseId,
  }
  return draft.allDay
    ? {
        ...common,
        all_day: true,
        starts_on: draft.day,
        ends_on: addDays(draft.day, draft.span),
        starts_at: null,
        ends_at: null,
      }
    : {
        ...common,
        all_day: false,
        starts_at: zonedToUtc(draft.day, draft.start, timeZone).toISOString(),
        ends_at: zonedToUtc(addDays(draft.day, draft.span), draft.end, timeZone).toISOString(),
        starts_on: null,
        ends_on: null,
      }
}

const INSTANTS = new Set(['starts_at', 'ends_at'])

function same(key: string, a: unknown, b: unknown) {
  if (INSTANTS.has(key) && typeof a === 'string' && typeof b === 'string')
    return Date.parse(a) === Date.parse(b)
  return (a ?? null) === (b ?? null)
}

/** Só os campos que mudaram: a fila não acusa conflito em campo que ninguém mexeu. */
export function changedFields(event: CalendarEvent, fields: EventFields): EventPatch {
  const patch: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(fields))
    if (!same(key, event[key as keyof EventFields], value)) patch[key] = value
  return patch as EventPatch
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export const durationOf = ({ start, end, span }: Draft) => minutesOf(end) - minutesOf(start) + span * DAY

/** Muda o começo e leva o fim junto: a duração fica. */
export function withStart(draft: Draft, start: string, duration = durationOf(draft)): Draft {
  if (!TIME.test(start)) return { ...draft, start }
  const end = minutesOf(start) + (duration > 0 ? duration : 60)
  // Só quem já passava da meia-noite continua podendo passar.
  return draft.span
    ? { ...draft, start, end: hhmm(end % DAY), span: Math.floor(end / DAY) }
    : { ...draft, start, end: hhmm(Math.min(end, LAST_MINUTE)) }
}

export const withEnd = (draft: Draft, end: string): Draft => ({
  ...draft,
  end,
  span: draft.span && end <= draft.start ? 1 : 0,
})

export const withDuration = (draft: Draft, minutes: number): Draft =>
  withStart({ ...draft, span: 0 }, draft.start, minutes)

export type DraftErrors = { title?: string; day?: string; end?: string; until?: string }

// Quem digita o ano passa por 0002: isso ainda não é uma data.
const DATE = /^2\d{3}-\d{2}-\d{2}$/
export const validDay = (day: string) => DATE.test(day)
const TIME = /^\d{2}:\d{2}$/

export function validate(draft: Draft): DraftErrors {
  const errors: DraftErrors = {}
  if (!draft.title.trim()) errors.title = 'Dê um nome ao evento'
  if (!validDay(draft.day)) errors.day = 'Escolha o dia'
  if (!draft.allDay) {
    if (!TIME.test(draft.start) || !TIME.test(draft.end)) errors.end = 'Escolha o começo e o fim'
    else if (durationOf(draft) <= 0) errors.end = 'O fim precisa ser depois do começo'
  }
  if (draft.recurrence && draft.until && draft.until < draft.day)
    errors.until = 'O fim da repetição precisa ser depois da data'
  return errors
}

const TIMES = new Set(['starts_at', 'ends_at', 'starts_on', 'ends_on', 'all_day'])

/**
 * O que o cartão já pode guardar sozinho: só o que mudou e está certo. Um horário pela metade não
 * segura o nome novo, e quem não mexeu no horário não o regrava.
 */
export function savable(event: CalendarEvent, draft: Draft, timeZone: string): EventPatch {
  const was = draftFrom(event, { day: draft.day }, timeZone, draft.workspaceId)
  const errors = validate(draft)
  const sameTime = (['day', 'allDay', 'start', 'end', 'span'] as const).every((k) => was[k] === draft[k])
  const keepTime = sameTime || errors.day !== undefined || errors.end !== undefined
  const ready: Draft = {
    ...draft,
    ...(errors.title ? { title: was.title } : {}),
    ...(errors.until || errors.day ? { recurrence: was.recurrence, until: was.until } : {}),
    ...(keepTime ? { day: was.day, allDay: was.allDay, start: was.start, end: was.end, span: was.span } : {}),
  }
  const patch = changedFields(event, fieldsOf(ready, timeZone))
  if (!keepTime) return patch
  return Object.fromEntries(Object.entries(patch).filter(([key]) => !TIMES.has(key)))
}
