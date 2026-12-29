import { type GoogleEventBody, type RawCalendar, type RawGoogleEvent } from './google.ts'

export function calendarName(calendar: RawCalendar): string {
  return calendar.summaryOverride ?? calendar.summary ?? calendar.id
}

export function writable(calendar: RawCalendar): boolean {
  return calendar.accessRole === 'owner' || calendar.accessRole === 'writer'
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** Agenda onde o app cria eventos: "Família" se der para escrever nela; senão a principal. */
export function pickTarget(calendars: RawCalendar[]): string {
  const family = calendars.find((c) => writable(c) && plain(calendarName(c)) === 'familia')
  return family?.id ?? calendars.find((c) => c.primary)?.id ?? 'primary'
}

/** Evento do Google como o app recebe (igual a GoogleEvent em src/features/calendar/types.ts). */
export type SlimEvent = {
  id: string
  calendarId: string
  title: string
  allDay: boolean
  start: string
  end: string
  location: string
  color: string
  htmlLink: string
}

/**
 * Criado pelo próprio app (tarefa ou evento espelhado): não volta como evento do Google. Quando a
 * pessoa muda "este e os próximos" no Google, ele cria outra série com as mesmas propriedades: essa
 * tem outro id e aparece como evento do Google.
 */
export function isMirrored(event: RawGoogleEvent): boolean {
  const id = event.extendedProperties?.private?.personalOsId
  return Boolean(id) && (event.recurringEventId ?? event.id) === googleEventId(id ?? '')
}

export function addDaysTo(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function slimEvent(event: RawGoogleEvent, calendar: RawCalendar): SlimEvent | null {
  if (event.status === 'cancelled') return null
  const base = {
    id: event.id,
    calendarId: calendar.id,
    title: event.summary?.trim() || 'Sem título',
    location: event.location ?? '',
    color: calendar.backgroundColor ?? '',
    htmlLink: event.htmlLink ?? '',
  }
  if (event.start?.date) {
    const start = event.start.date
    // O Google dá o fim exclusivo (dia seguinte ao último); o app usa o último dia.
    const end = event.end?.date ? addDaysTo(event.end.date, -1) : start
    return { ...base, allDay: true, start, end: end < start ? start : end }
  }
  const start = event.start?.dateTime
  const end = event.end?.dateTime ?? start
  if (!start || !end) return null
  return { ...base, allDay: false, start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

/** Tarefa com horário ocupa meia hora no Google (como na grade do app). */
export const TASK_MINUTES = 30

/** Id fixo por item: repetir o envio nunca cria evento duplicado (o Google responde 409). */
export function googleEventId(sourceId: string): string {
  return `pos${sourceId.replace(/-/g, '').toLowerCase()}`
}

export type TaskSource = {
  id: string
  title: string
  due_at: string | null
  has_time: boolean
  completed_at: string | null
}

export type EventSource = {
  id: string
  title: string
  all_day: boolean
  starts_at: string | null
  ends_at: string | null
  starts_on: string | null
  ends_on: string | null
  location: string
  notes: string
  recurrence?: string | null
  recurrence_until?: string | null
  recurrence_skip?: string[] | null
}

const timedAt = (iso: string, timeZone: string) => ({
  dateTime: new Date(iso).toISOString(),
  timeZone,
  date: null,
})

export function taskToGoogle(task: TaskSource, timeZone: string, appUrl: string): GoogleEventBody {
  if (!task.due_at || !task.has_time) throw new Error('Tarefa sem horário não vai para a agenda')
  const start = new Date(task.due_at)
  const end = new Date(start.getTime() + TASK_MINUTES * 60_000)
  return {
    id: googleEventId(task.id),
    summary: `${task.completed_at ? '✓ ' : ''}${task.title}`,
    description: `Tarefa no Personal OS: ${appUrl}/tarefas?tarefa=${task.id}`,
    start: timedAt(start.toISOString(), timeZone),
    end: timedAt(end.toISOString(), timeZone),
    status: 'confirmed',
    extendedProperties: { private: { personalOsId: task.id, personalOsType: 'task' } },
  }
}

/** Data e hora de parede no fuso: { day: '2026-12-22', time: '14:00:00' }. */
export function wallClock(instant: number, timeZone: string): { day: string; time: string } {
  const text = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' }).format(
    instant,
  )
  return { day: text.slice(0, 10), time: text.slice(11, 19) }
}

/** Último segundo do dia no fuso, em UTC. */
function endOfDay(day: string, timeZone: string): Date {
  const wall = Date.parse(`${day}T23:59:59Z`)
  const offset = (at: number) => {
    const local = wallClock(at, timeZone)
    return Date.parse(`${local.day}T${local.time}Z`) - at
  }
  return new Date(wall - offset(wall - offset(wall)))
}

const compact = (text: string) => text.replace(/[-:]/g, '')

/**
 * A regra do app em RRULE do Google. No app, dia 31 vira o último dia do mês mais curto;
 * no RRULE puro, esse mês seria pulado. O BYSETPOS=-1 pega o último dia que existir.
 */
function googleRule(rule: string, first: string): string {
  const lastOf = (day: number) =>
    `BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`
  if (rule.startsWith('FREQ=YEARLY') && first.endsWith('-02-29')) return `${rule};BYMONTH=2;${lastOf(29)}`
  if (!rule.startsWith('FREQ=MONTHLY')) return rule
  const day = Number(/BYMONTHDAY=(\d+)/.exec(rule)?.[1] ?? first.slice(8, 10))
  return day > 28 ? `${rule.replace(/;BYMONTHDAY=\d+/, '')};${lastOf(day)}` : rule
}

export function googleRecurrence(event: EventSource, timeZone: string): string[] | null {
  if (!event.recurrence) return null
  const start = event.starts_at ? wallClock(Date.parse(event.starts_at), timeZone) : null
  const first = event.all_day ? event.starts_on : start?.day
  if (!first) return null
  let rule = googleRule(event.recurrence, first)
  if (event.recurrence_until)
    rule += event.all_day
      ? `;UNTIL=${compact(event.recurrence_until)}`
      : `;UNTIL=${compact(endOfDay(event.recurrence_until, timeZone).toISOString().slice(0, 19))}Z`
  const skip = event.recurrence_skip ?? []
  if (skip.length === 0) return [`RRULE:${rule}`]
  return [
    `RRULE:${rule}`,
    event.all_day
      ? `EXDATE;VALUE=DATE:${skip.map(compact).join(',')}`
      : `EXDATE;TZID=${timeZone}:${skip.map((day) => `${compact(day)}T${compact(start?.time ?? '')}`).join(',')}`,
  ]
}

/** Começo da linha que o app põe no fim da descrição do evento. */
export const APP_LINK = 'Evento no Personal OS:'

export function eventToGoogle(event: EventSource, timeZone: string, appUrl: string): GoogleEventBody {
  const link = `${APP_LINK} ${appUrl}/agenda?evento=${event.id}`
  const notes = event.notes.trim()
  const common = {
    id: googleEventId(event.id),
    summary: event.title,
    // Sempre enviados: vazio limpa no Google o que foi apagado no app.
    description: notes ? `${notes}\n\n${link}` : link,
    location: event.location,
    status: 'confirmed' as const,
    extendedProperties: { private: { personalOsId: event.id, personalOsType: 'event' } },
    // null tira a repetição de um evento que deixou de se repetir.
    recurrence: googleRecurrence(event, timeZone),
  }
  if (event.all_day) {
    if (!event.starts_on || !event.ends_on) throw new Error('Evento de dia inteiro sem data')
    return {
      ...common,
      start: { date: event.starts_on, dateTime: null },
      end: { date: addDaysTo(event.ends_on, 1), dateTime: null },
    }
  }
  if (!event.starts_at || !event.ends_at) throw new Error('Evento sem horário')
  return { ...common, start: timedAt(event.starts_at, timeZone), end: timedAt(event.ends_at, timeZone) }
}
