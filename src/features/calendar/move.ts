import { type Task } from '@/features/tasks'
import { zonedToUtc } from '@/lib/dates'

import { type EventPatch } from './api'
import { HOUR_PX } from './week'

/** Arrastar encaixa de 15 em 15 minutos. */
export const STEP_MINUTES = 15
const DAY_MINUTES = 24 * 60

/** Minuto do dia na altura `y` (px desde o topo da grade), encaixado e dentro do dia. */
export function minutesAt(y: number, fromHour: number): number {
  const minutes = fromHour * 60 + (y / HOUR_PX) * 60
  const snapped = Math.round(minutes / STEP_MINUTES) * STEP_MINUTES
  return Math.min(Math.max(snapped, 0), DAY_MINUTES - STEP_MINUTES)
}

export const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function taskMove(day: string, minutes: number, timeZone: string): Pick<Task, 'due_at' | 'has_time'> {
  return { due_at: zonedToUtc(day, clock(minutes), timeZone).toISOString(), has_time: true }
}

/** Muda o começo e mantém a duração. */
export function eventMove(
  event: { starts_at: string | null; ends_at: string | null },
  day: string,
  minutes: number,
  timeZone: string,
): EventPatch | null {
  if (!event.starts_at || !event.ends_at) return null
  const start = zonedToUtc(day, clock(minutes), timeZone).getTime()
  const duration = Date.parse(event.ends_at) - Date.parse(event.starts_at)
  return { starts_at: new Date(start).toISOString(), ends_at: new Date(start + duration).toISOString() }
}

/** Estica ou encolhe pela borda de baixo: muda o fim, com no mínimo quinze minutos, sem passar do dia. */
export function eventResize(
  event: { starts_at: string | null; ends_at: string | null },
  day: string,
  minutes: number,
  timeZone: string,
): EventPatch | null {
  if (!event.starts_at || !event.ends_at) return null
  const least = Date.parse(event.starts_at) + STEP_MINUTES * 60_000
  const end = zonedToUtc(day, clock(Math.min(minutes, DAY_MINUTES - STEP_MINUTES)), timeZone).getTime()
  return { ends_at: new Date(Math.max(least, end)).toISOString() }
}

/** Tira o horário e mantém o dia. */
export const untimed = (day: string): Pick<Task, 'due_at' | 'has_time'> => ({
  due_at: `${day}T00:00:00.000Z`,
  has_time: false,
})
