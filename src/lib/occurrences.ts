import { addDays, daysBetween, localDateKey, localTime, zonedToUtc } from './dates.ts'
import { occursOn } from './recurrence.ts'

/** O que as contas precisam de um evento, venha da tela ou do conector do Claude. */
export type Timed = {
  all_day: boolean
  starts_at: string | null
  ends_at: string | null
  starts_on: string | null
  ends_on: string | null
  recurrence: string | null
  recurrence_until: string | null
  recurrence_skip: string[] | null
}

/** Até onde procurar a próxima ocorrência: cobre qualquer regra que o app cria. */
const HORIZON = 1500

/** Dia local em que o evento (ou a primeira ocorrência da série) começa. */
export function firstDay(event: Timed, timeZone: string): string {
  if (event.all_day) return event.starts_on ?? ''
  return event.starts_at ? localDateKey(new Date(event.starts_at), timeZone) : ''
}

/** A série acontece neste dia? Evento comum: só no dia dele. */
export function happensOn(event: Timed, day: string, timeZone: string): boolean {
  const first = firstDay(event, timeZone)
  if (!event.recurrence) return day === first
  if (event.recurrence_until && day > event.recurrence_until) return false
  if ((event.recurrence_skip ?? []).includes(day)) return false
  return occursOn(event.recurrence, first, day)
}

/** O mesmo registro com as datas da ocorrência: a hora de parede e a duração se mantêm. */
export function occurrenceOn<E extends Timed>(event: E, day: string, timeZone: string): E {
  const first = firstDay(event, timeZone)
  if (!event.recurrence || day === first) return event
  if (event.all_day) {
    const span = event.starts_on && event.ends_on ? daysBetween(event.starts_on, event.ends_on) : 0
    return { ...event, starts_on: day, ends_on: addDays(day, span) }
  }
  if (!event.starts_at || !event.ends_at) return event
  const start = zonedToUtc(day, localTime(new Date(event.starts_at), timeZone), timeZone).getTime()
  const duration = Date.parse(event.ends_at) - Date.parse(event.starts_at)
  return {
    ...event,
    starts_at: new Date(start).toISOString(),
    ends_at: new Date(start + duration).toISOString(),
  }
}

/** Ocorrências que tocam o dia: a que começa nele e as que ainda não acabaram. */
export function occurrencesTouching<E extends Timed>(
  event: E,
  day: string,
  timeZone: string,
): { day: string; event: E }[] {
  const first = firstDay(event, timeZone)
  if (!event.recurrence) return [{ day: first, event }]
  const span = event.all_day
    ? daysBetween(event.starts_on ?? day, event.ends_on ?? day)
    : Math.ceil((Date.parse(event.ends_at ?? '') - Date.parse(event.starts_at ?? '')) / 86_400_000)
  const found: { day: string; event: E }[] = []
  for (let back = span; back >= 0; back -= 1) {
    const start = addDays(day, -back)
    if (happensOn(event, start, timeZone))
      found.push({ day: start, event: occurrenceOn(event, start, timeZone) })
  }
  return found
}

/** Primeira ocorrência de `from` em diante; sem nenhuma, null. */
export function nextDayOf(event: Timed, from: string, timeZone: string): string | null {
  const first = firstDay(event, timeZone)
  if (!event.recurrence) return first >= from ? first : null
  let day = first > from ? first : from
  for (let i = 0; i < HORIZON; i += 1) {
    if (event.recurrence_until && day > event.recurrence_until) return null
    if (happensOn(event, day, timeZone)) return day
    day = addDays(day, 1)
  }
  return null
}
