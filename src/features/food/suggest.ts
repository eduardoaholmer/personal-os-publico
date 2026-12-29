import { addDays, daysBetween, weekdayOf } from '@/lib/dates'

import { onDay, WEEKDAY_PLURAL } from './labels'
import { alive, type Clock, entryOf, type FoodData, isOpen, type Slot, weekOf } from './logic'
import { missingFor, type Pantry } from './shopping'
import { type Book, type Dish } from './types'

export type Choice = { dish: Dish; why: string }
export type Suggestion = { slot: Slot; choices: Choice[] }

/** Quantos dias para trás o hábito é procurado. */
const MEMORY = 56

type Context = {
  data: FoodData
  slots: Slot[]
  clock: Clock
  weekStart: number
  pantry: Pantry
  book: Book
}

/**
 * Para cada refeição vazia, os pratos da pessoa que fazem sentido ali, com o motivo. O motivo é
 * sempre algo que o app sabe: o que ela repete, o que ela mais come e quando foi a última vez.
 */
export function suggestWeek({ data, slots, clock, weekStart, pantry, book }: Context): Suggestion[] {
  const { today } = clock
  const dishes = alive(data.dishes)
  const past = data.entries.filter(
    (e) => !e.deleted_at && e.eaten_at && e.dish_id && daysBetween(e.day, today) <= MEMORY && e.day <= today,
  )
  const taken = new Map<string, number>()
  const onDays = new Set<string>()
  const take = (day: string, id: string) => {
    taken.set(id, (taken.get(id) ?? 0) + 1)
    onDays.add(`${day}:${id}`)
  }
  for (const s of slots) if (s.dish) take(s.day, s.dish.id)

  const out: Suggestion[] = []
  for (const slot of slots.filter((s) => isOpen(s, clock))) {
    const here = past.filter((e) => e.meal_id === slot.meal.id)
    const count = (list: typeof past, id: string) => list.filter((e) => e.dish_id === id).length
    const weekday = weekdayOf(slot.day)
    const sameDay = here.filter((e) => weekdayOf(e.day) === weekday)
    const most = Math.max(0, ...dishes.map((d) => count(here, d.id)))
    const ranked = dishes
      .map((dish) => {
        const inMeal = count(here, dish.id)
        const inWeekday = count(sameDay, dish.id)
        const last = past
          .filter((e) => e.dish_id === dish.id)
          .reduce((day, e) => (e.day > day ? e.day : day), '')
        // Peixe não vira café da manhã: só entra o que já foi comido nesta refeição. Sem
        // histórico nenhum nela, vale qualquer prato.
        if (!inMeal && here.length) return null
        const why =
          inWeekday >= 2
            ? `repete ${WEEKDAY_PLURAL[weekday]}`
            : inMeal >= 2 && inMeal === most
              ? 'o mais comum'
              : last
                ? `última ${onDay(last, today)}`
                : 'novo por aqui'
        const score =
          (inWeekday >= 2 ? 100 + inWeekday : inMeal >= 2 && inMeal === most ? 80 : 40 + inMeal) +
          (missingFor(dish, weekOf(slot.day, weekStart), pantry, book).length ? 0 : 15) -
          (onDays.has(`${slot.day}:${dish.id}`) ? 60 : 0) -
          (taken.get(dish.id) ?? 0) * 20
        return { dish, why, score }
      })
      .filter((c) => c !== null)
      .sort((a, b) => b.score - a.score || a.dish.name.localeCompare(b.dish.name, 'pt-BR'))
    const [first] = ranked
    if (!first) continue
    take(slot.day, first.dish.id)
    out.push({ slot, choices: ranked.slice(0, 6).map(({ dish, why }) => ({ dish, why })) })
  }
  return out
}

/** O que a semana passada tinha em cada refeição que agora está vazia. Fora de casa não se copia. */
export function copyLastWeek(data: FoodData, slots: Slot[], clock: Clock) {
  const alives = new Set(alive(data.dishes).map((d) => d.id))
  return slots
    .filter((s) => isOpen(s, clock))
    .flatMap((slot) => {
      const from = entryOf(data.entries, addDays(slot.day, -7), slot.meal.id)
      if (from?.place !== 'home' || (from.dish_id && !alives.has(from.dish_id))) return []
      return [{ slot, from }]
    })
}
