import { addDays } from '@/lib/dates'

import { countDish, countEntry, plus } from './count'
import { type ReadyFood } from './hooks'
import { clock as hour, count, rounded, whole } from './labels'
import {
  average,
  type Clock,
  dayCount,
  type DayCount,
  isMissed,
  isOpen,
  isOut,
  type Slot,
  weekOf,
} from './logic'
import { plateScale, type Slice, slicesOf } from './plate'
import { lacksIn, missingFor } from './shopping'
import { type Dish, type Ingredient } from './types'

/** O que é, se dá para fazer agora e os botões de marcar. */
export function readiness(food: ReadyFood, slot: Slot) {
  const { pantry, book, showCounts } = food
  const { entry, dish } = slot
  const home = dish && entry?.place === 'home' && !entry.eaten_at ? dish : null
  const lacking = home ? missingFor(home, weekOf(slot.day, food.weekStart), pantry, book) : []
  const counted = entry && showCounts ? countEntry(entry, dish, book) : null
  const kcal = counted ? `${counted.missing ? 'ao menos ' : ''}${whole(counted.nums[0])} kcal` : ''
  /** Só o prato com ingredientes tem o que conferir. */
  const checked = Boolean(home?.items.length)
  return { lacking, checked, counted, kcal }
}

/** "✓ 312 kcal", "! Falta 1", "? Sem marcar". `mark` é o sinal que sobra quando só o prato aparece. */
export function slotState(food: ReadyFood, slot: Slot): { text: string; tone: string; mark?: '!' | '?' } {
  const { entry, dish, status } = slot
  const counted = entry && food.showCounts && status !== 'late' ? countEntry(entry, dish, food.book) : null
  const kcal = counted ? `${whole(counted.nums[0])} kcal` : ''
  if (status === 'done')
    return {
      text: entry?.place === 'skipped' ? '✓ Pulou' : `✓ ${kcal || (isOut(slot) ? 'Fora' : 'Comi')}`,
      tone: 'text-success',
    }
  if (status === 'late') return { text: '? Sem marcar', tone: 'text-warning-fg', mark: '?' }
  if (!entry)
    return isOpen(slot, food.clock)
      ? { text: '+ Planejar', tone: 'text-link' }
      : { text: 'Sem registro', tone: 'text-fg-3' }
  const { length } = readiness(food, slot).lacking
  if (length)
    return { text: `! ${length === 1 ? 'Falta' : 'Faltam'} ${length}`, tone: 'text-warning-fg', mark: '!' }
  const where = isOut(slot) ? 'Fora' : entry.place === 'leftover' ? 'Sobras' : 'No plano'
  return { text: kcal || where, tone: 'text-fg-2' }
}

/** A conta por porção de um prato, para as listas: "631 kcal". */
export const dishKcal = (food: ReadyFood, dish: Dish) => {
  const counted = food.showCounts ? countDish(dish, food.book) : null
  return counted ? `${whole(counted.nums[0])} kcal` : ''
}
/** "631 kcal, 30 min". */
export const dishFacts = (food: ReadyFood, dish: Dish) =>
  [dishKcal(food, dish), dish.prep_minutes ? `${dish.prep_minutes} min` : ''].filter(Boolean).join(', ')

// O prato --------------------------------------------------------------------------------

/**
 * full: com o que vai nele; clean: já comeu; covered: não se sabe o que tem dentro; empty: espera um
 * plano; none: passou sem registro ou foi pulada.
 */
export type PlateLook = {
  kind: 'full' | 'clean' | 'covered' | 'empty' | 'none'
  slices: Slice[]
  /** De 0 a 1: mais calorias, prato maior. */
  scale: number
}

/** O que vai na refeição, já na quantidade que a pessoa come. */
export function mealItems({ entry, dish }: Slot): Ingredient[] {
  if (entry?.items?.length) return entry.items
  if (!dish) return []
  const share = (entry?.portions ?? 1) / dish.servings
  if (share === 1) return dish.items
  const part = (n: number | null) => n && Math.round(n * share * 10) / 10
  return dish.items.map((i) => ({ ...i, qty: part(i.qty), grams: part(i.grams) || null }))
}

export function plateOf(food: ReadyFood, slot: Slot): PlateLook {
  const { entry } = slot
  if (!entry || entry.place === 'skipped')
    return {
      kind: !entry && isOpen(slot, food.clock) ? 'empty' : 'none',
      slices: [],
      scale: plateScale(null),
    }
  const { checked, counted } = readiness(food, slot)
  const week = weekOf(slot.day, food.weekStart)
  const slices = slicesOf(
    mealItems(slot),
    food.book,
    checked && slot.status !== 'late' ? lacksIn(week, food.pantry, food.book) : undefined,
  )
  return {
    kind: !slices.length ? 'covered' : slot.status === 'done' ? 'clean' : 'full',
    slices,
    scale: plateScale(counted?.nums[0]),
  }
}

/** O prato fora do plano, na lista e nas escolhas. Com a semana, mostra o que falta nela. */
export function dishPlate(food: ReadyFood, dish: Dish, week?: string): PlateLook {
  const counted = food.showCounts ? countDish(dish, food.book) : null
  const slices = slicesOf(dish.items, food.book, week ? lacksIn(week, food.pantry, food.book) : undefined)
  return { kind: slices.length ? 'full' : 'covered', slices, scale: plateScale(counted?.nums[0]) }
}

// O dia ---------------------------------------------------------------------------------

/** O dia de hoje e os sete últimos, prontos para as telas de calorias. */
export function countsOf(food: ReadyFood) {
  const { data, clock, book, dayOf } = food
  const days = Array.from({ length: 7 }, (_, i) =>
    dayCount(data, addDays(clock.today, i - 6), clock, book, dayOf),
  )
  const today = days[6] as DayCount
  const closes = plus(today.eaten, today.ahead)
  /** As refeições que ainda vão somar hoje. */
  const ahead = today.parts.filter((p) => p.count && p.slot.status !== 'done').map((p) => p.slot)
  return { days, today, closes, ahead, average: average(days.slice(0, 6)) }
}

/** Até quantas calorias de diferença ainda é "na meta". */
const NEAR = 60
const meals = (n: number) => count(n, 'refeição', 'refeições')

/** O dia numa frase: como ele fecha, ou o que ainda não dá para dizer. */
export function dayLine(day: DayCount, goal: number | null, clock: Clock): string {
  const slots = day.parts.map((p) => p.slot)
  const left = slots.filter((s) => s.status !== 'done')
  const eaten = rounded(day.eaten[0])
  const closes = rounded(day.eaten[0] + day.ahead[0])
  if (!left.length) {
    if (day.uncounted) return `Tudo marcado, ${meals(day.uncounted)} sem conta`
    if (!goal) return 'Dia completo'
    const gap = goal - eaten
    if (Math.abs(gap) < NEAR) return 'Dia completo, na meta'
    return `Dia completo, ${whole(Math.abs(gap))} ${gap > 0 ? 'abaixo' : 'acima'} da meta`
  }
  if (closes > eaten) return `Com o plano, o dia fecha em ${day.uncounted ? 'ao menos ' : ''}${whole(closes)}`
  const missed = left.filter((s) => isMissed(s, clock))
  if (missed.length === left.length) return `Falta marcar ${meals(missed.length)}`
  if (left.some((s) => s.entry && !isMissed(s, clock))) return 'O que falta comer está sem conta'
  return left.length < slots.length ? 'O resto do dia está sem plano' : 'Nada marcado ainda'
}

/** A mesma frase para quem desligou as calorias. */
export function plainDayLine(slots: Slot[], clock: Clock): string {
  const left = slots.filter((s) => s.status !== 'done')
  if (!left.length) return 'Dia completo'
  const next = left.find((s) => s.status === 'next')
  if (!next) return `Falta marcar ${meals(left.filter((s) => isMissed(s, clock)).length)}`
  return `A próxima é ${next.meal.name.charAt(0).toLowerCase()}${next.meal.name.slice(1)}, ${hour(next.meal.at_time)}`
}
