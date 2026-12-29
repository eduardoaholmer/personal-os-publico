import { addDays, daysBetween, weekdayOf } from '@/lib/dates'

import { type Count, countEntry, plus, ZERO } from './count'
import { type Book, type Dish, type Entry, type Grocery, type Meal, type Nums, type OwnFood } from './types'

export type FoodData = {
  meals: Meal[]
  dishes: Dish[]
  entries: Entry[]
  own: OwnFood[]
  groceries: Grocery[]
}

type Row = { deleted_at: string | null; created_at: string }
export const alive = <T extends Row>(rows: T[]) => rows.filter((row) => !row.deleted_at)

/** Primeiro dia da semana de um dia (0 = domingo, 1 = segunda). */
export const weekOf = (day: string, weekStart: number) =>
  addDays(day, -((weekdayOf(day) - weekStart + 7) % 7))
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i))

/** As refeições ligadas, na ordem da pessoa. */
export const activeMeals = (meals: Meal[]) =>
  alive(meals)
    .filter((m) => !m.hidden)
    .sort((a, b) => a.position - b.position || a.at_time.localeCompare(b.at_time))

/**
 * done: comeu (ou pulou); next: a próxima de hoje; planned: no plano; late: já passou e não foi
 * marcada; empty: sem plano.
 */
export type SlotStatus = 'done' | 'next' | 'planned' | 'late' | 'empty'
export type Slot = {
  day: string
  meal: Meal
  entry: Entry | null
  dish: Dish | null
  name: string
  status: SlotStatus
}

/** Depois de quanto tempo a refeição de hoje deixa de ser "a próxima". */
const GRACE_MINUTES = 120
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Dois aparelhos podem ter escrito a mesma refeição: vale a comida e, depois, a mais nova. */
export function entryOf(entries: Entry[], day: string, mealId: string): Entry | null {
  return entries
    .filter((e) => !e.deleted_at && e.day === day && e.meal_id === mealId)
    .reduce<Entry | null>((best, e) => {
      if (!best) return e
      if (Boolean(best.eaten_at) !== Boolean(e.eaten_at)) return e.eaten_at ? e : best
      return e.created_at > best.created_at ? e : best
    }, null)
}

export type Clock = { today: string; time: string }

/** As refeições de um dia, na ordem, com o prato e a situação de cada uma. */
export function slotsOf(data: FoodData, day: string, { today, time }: Clock): Slot[] {
  const now = minutes(time)
  let next = false
  return activeMeals(data.meals).map((meal) => {
    const entry = entryOf(data.entries, day, meal.id)
    const dish = entry?.dish_id ? (data.dishes.find((d) => d.id === entry.dish_id) ?? null) : null
    let status: SlotStatus = 'empty'
    if (entry?.eaten_at) status = 'done'
    else {
      const passed = day < today || (day === today && minutes(meal.at_time) + GRACE_MINUTES < now)
      if (day === today && !passed && !next) {
        next = true
        status = 'next'
      } else if (entry) status = passed ? 'late' : 'planned'
    }
    const name = entry ? (entry.eaten_at ? entry.name : (dish?.name ?? entry.name)) : ''
    return { day, meal, entry, dish: dish && !dish.deleted_at ? dish : null, name, status }
  })
}

export const isOut = (slot: Slot) => slot.entry?.place === 'out'
/** A que ainda pode ganhar um plano: vazia, de hoje em diante. */
export const isOpen = (slot: Slot, { today, time }: Clock) =>
  !slot.entry &&
  (slot.day > today || (slot.day === today && minutes(slot.meal.at_time) + GRACE_MINUTES >= minutes(time)))

/** Já passou e não foi marcada, com ou sem plano. */
export const isMissed = (slot: Slot, clock: Clock) =>
  slot.status === 'late' || (slot.status === 'empty' && !isOpen(slot, clock))

/** A próxima refeição: a de hoje ou, acabando o dia, a primeira de amanhã. */
export function nextSlot(data: FoodData, clock: Clock): Slot | null {
  const today = slotsOf(data, clock.today, clock).find((s) => s.status === 'next')
  return today ?? slotsOf(data, addDays(clock.today, 1), clock)[0] ?? null
}

// O dia em números --------------------------------------------------------------------

export type DayCount = {
  day: string
  eaten: Nums
  /** O que o plano ainda traz (só de hoje em diante). */
  ahead: Nums
  parts: Array<{ slot: Slot; count: Count | null }>
  /** Refeições com nome e sem conta, ou com ingrediente sem valor. */
  uncounted: number
  /** Todas as refeições marcadas e contadas: só esses dias entram na média. */
  complete: boolean
}

export function dayCount(
  data: FoodData,
  day: string,
  clock: Clock,
  book: Book,
  dayOf: (iso: string) => string,
): DayCount {
  const slots = slotsOf(data, day, clock)
  const shown = new Set(slots.map((s) => s.meal.id))
  const parts = slots.map((slot) => ({
    slot,
    count: slot.entry && slot.status !== 'late' ? countEntry(slot.entry, slot.dish, book) : null,
  }))
  let eaten = ZERO
  let ahead = ZERO
  let uncounted = 0
  for (const { slot, count } of parts) {
    if (count) {
      if (slot.status === 'done') eaten = plus(eaten, count.nums)
      else ahead = plus(ahead, count.nums)
    }
    if (slot.entry && slot.status !== 'late' && (!count || count.missing)) uncounted += 1
  }
  // Refeição desligada continua contando no dia em que foi comida.
  for (const meal of data.meals) {
    if (shown.has(meal.id)) continue
    const entry = entryOf(data.entries, day, meal.id)
    if (!entry?.eaten_at) continue
    const count = countEntry(entry, null, book)
    if (count) eaten = plus(eaten, count.nums)
    if (!count || count.missing) uncounted += 1
  }
  // Refeição criada depois não deixa os dias antigos incompletos.
  const asked = slots.filter((s) => s.entry || dayOf(s.meal.created_at) <= day)
  const complete = uncounted === 0 && asked.length > 0 && asked.every((s) => s.status === 'done')
  return { day, eaten, ahead, parts, uncounted, complete }
}

export const average = (days: DayCount[]) => {
  const full = days.filter((d) => d.complete)
  return { days: full.length, kcal: full.reduce((sum, d) => sum + d.eaten[0], 0) / (full.length || 1) }
}

// A semana -------------------------------------------------------------------------------

/** Quantas refeições têm plano ou registro, e quantas são em casa e fora. Pular não conta em nenhum dos dois. */
export function weekTally(slots: Slot[]) {
  const written = slots.filter((s) => s.entry)
  const out = written.filter(isOut).length
  const skipped = written.filter((s) => s.entry?.place === 'skipped').length
  return { total: slots.length, written: written.length, out, home: written.length - out - skipped }
}

/** Quantas vezes cada prato foi comido nos últimos 30 dias. */
export function dishTimes(entries: Entry[], today: string): Map<string, number> {
  const times = new Map<string, number>()
  for (const e of entries) {
    if (e.deleted_at || !e.eaten_at || !e.dish_id) continue
    const ago = daysBetween(e.day, today)
    if (ago >= 0 && ago < 30) times.set(e.dish_id, (times.get(e.dish_id) ?? 0) + 1)
  }
  return times
}

/** Os pratos que mais se repetem primeiro; empate, em ordem alfabética. */
export function rankDishes(dishes: Dish[], times: Map<string, number>): Dish[] {
  return alive(dishes).sort(
    (a, b) => (times.get(b.id) ?? 0) - (times.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'pt-BR'),
  )
}
