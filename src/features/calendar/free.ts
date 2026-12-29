import { addDays, daysBetween } from '@/lib/dates'

import { busyMinutes, type DayChip, type DayItems, type TimedItem } from './items'
import { type Span, weekDays } from './week'

/** O pedaço do dia que conta como tempo da pessoa, em minutos desde a meia-noite. */
export type DayWindow = Span
export const DEFAULT_WINDOW: DayWindow = { start: 8 * 60, end: 22 * 60 }
const DAY_MINUTES = 24 * 60

/** O horário guardado nas preferências; o que não fizer sentido vira o padrão. */
export function dayWindowOf(saved: unknown): DayWindow {
  const { start, end } = (saved ?? {}) as Partial<DayWindow>
  const valid =
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    Number(start) >= 0 &&
    Number(end) <= DAY_MINUTES &&
    Number(end) - Number(start) >= 60
  return valid ? { start: Number(start), end: Number(end) } : DEFAULT_WINDOW
}

/** O dia de hoje e que horas são, em minutos. */
export type Clock = { today: string; minutes: number }

/** Menos que isto não é um vão: é a folga entre duas coisas. */
const SHORTEST_GAP = 15

/** Os vãos do dia, dentro do horário da pessoa e de agora em diante. Tarefa com hora ocupa meia hora. */
export function gapsOf({ day, timed }: DayItems, clock: Clock, window: DayWindow): Span[] {
  if (day < clock.today) return []
  let from = Math.max(window.start, day === clock.today ? clock.minutes : 0)
  const gaps: Span[] = []
  for (const item of timed.filter((i) => !i.done).sort((a, b) => a.start - b.start)) {
    if (item.start > from) gaps.push({ start: from, end: Math.min(item.start, window.end) })
    from = Math.max(from, item.end)
  }
  gaps.push({ start: from, end: window.end })
  return gaps.filter((gap) => gap.end - gap.start >= SHORTEST_GAP)
}

export const freeMinutes = (day: DayItems, clock: Clock, window: DayWindow): number =>
  gapsOf(day, clock, window).reduce((sum, gap) => sum + gap.end - gap.start, 0)

const HALF_HOUR = 30
const nextHalfHour = (minutes: number) => Math.ceil(minutes / HALF_HOUR) * HALF_HOUR

/** Onde começa o que se marca num vão: na meia hora cheia, se ela ainda couber. */
export const startIn = (gap: Span): number => {
  const round = nextHalfHour(gap.start)
  return round < gap.end ? round : gap.start
}

export type Slot = { day: string; start: number }

/** Os próximos horários em que `minutes` cabem, no máximo dois por dia. */
export function nextSlots(
  days: DayItems[],
  clock: Clock,
  window: DayWindow,
  minutes: number,
  count: number,
): Slot[] {
  return days
    .flatMap((day) =>
      gapsOf(day, clock, window)
        .map((gap) => ({ day: day.day, start: nextHalfHour(gap.start), end: gap.end }))
        .filter((slot) => slot.end - slot.start >= minutes)
        .slice(0, 2),
    )
    .slice(0, count)
    .map(({ day, start }) => ({ day, start }))
}

/** O que já está marcado por cima deste intervalo. Tarefa com hora é um lembrete, não um compromisso. */
export const conflictsOf = (span: Span, items: TimedItem[], self?: string): TimedItem[] =>
  items.filter(
    (item) =>
      item.key !== self &&
      item.kind !== 'task' &&
      !item.done &&
      item.start < span.end &&
      item.end > span.start,
  )

/** Prazos e dia inteiro. A tarefa aberta de um dia que passou está atrasada: fica só em "Para encaixar". */
export const deadlinesOf = ({ day, chips }: DayItems, today: string): DayChip[] =>
  chips.filter((chip) => day >= today || chip.kind !== 'task' || chip.done)

/** O losango na faixa: há prazo ou marco em aberto. */
export const hasDeadline = (day: DayItems, today: string): boolean =>
  deadlinesOf(day, today).some((chip) => (chip.kind === 'task' || chip.kind === 'milestone') && !chip.done)

/**
 * Seis semanas: a passada, esta e as quatro seguintes. Quando a pessoa vai mais longe, a faixa vai
 * junto e continua mostrando uma semana antes da escolhida.
 */
export function sixWeeks(today: string, weekStart: number, focus: string): string[][] {
  const first = addDays(weekDays(today, weekStart)[0] as string, -7)
  const away = Math.floor(daysBetween(first, focus) / 7)
  const from = away < 0 || away > 5 ? addDays(first, (away - 1) * 7) : first
  return Array.from({ length: 6 }, (_, i) => weekDays(addDays(from, i * 7), weekStart))
}

export type Moment = 'past' | 'now' | 'ahead'
export function momentOf(item: Span, day: string, clock: Clock): Moment {
  if (day !== clock.today) return day < clock.today ? 'past' : 'ahead'
  if (item.end <= clock.minutes) return 'past'
  return item.start <= clock.minutes ? 'now' : 'ahead'
}

/** Minutos marcados por espaço, da chave do espaço ("google" para o Google) à soma da semana. */
export function minutesBySpace(days: DayItems[]): Map<string, number> {
  const total = new Map<string, number>()
  for (const { timed } of days)
    for (const item of timed) {
      if (item.kind === 'task') continue
      const key = item.workspaceId ?? 'google'
      total.set(key, (total.get(key) ?? 0) + item.end - item.start)
    }
  return total
}

export const busyIn = (days: DayItems[]): number => days.reduce((sum, day) => sum + busyMinutes(day), 0)
