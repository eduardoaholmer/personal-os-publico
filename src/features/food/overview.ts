import { toast } from '@/components/ui'
import { addDays } from '@/lib/dates'
import { type Notice } from '@/lib/notice'

import { type FoodActions, type ReadyFood, useFood, useFoodActions, weekView } from './hooks'
import { insights } from './insights'
import { type Slot, nextSlot, slotsOf, weekOf } from './logic'
import { countsOf, readiness } from './readiness'
import { type ShopItem } from './shopping'

/** O dia de comida para o dashboard: a próxima refeição, as de hoje, as calorias e os avisos. */
export function useMealOverview() {
  const food = useFood()
  const actions = useFoodActions(food)
  const { data, clock, book, ready, isPending, isError, refetch } = food
  const full = ready && book ? { ...food, book } : null
  return {
    next: nextSlot(data, clock),
    today: slotsOf(data, clock.today, clock),
    /** Só depois do primeiro prato ou da primeira refeição escrita. */
    started: data.entries.length > 0 || data.dishes.length > 0,
    canMark: Boolean(full),
    eat: actions.eat,
    day: clock.today,
    energy: full ? energyOf(full) : null,
    kcalOf: (slot: Slot) => (full ? readiness(full, slot).kcal : ''),
    notices: full ? noticesOf(full, actions) : [],
    isPending,
    isError,
    refetch,
  }
}
export type MealOverview = ReturnType<typeof useMealOverview>

/** Só com meta e com a conta ligada: sem uma das duas, não há o que medir. */
function energyOf(food: ReadyFood) {
  const goal = food.goal.kcal
  if (!goal || !food.showCounts) return null
  const { today, closes } = countsOf(food)
  return { eaten: today.eaten[0], closes: closes[0], goal }
}

/** O que pede uma decisão até amanhã: descongelar e comprar. O resto fica na tela de Alimentação. */
function noticesOf(food: ReadyFood, actions: FoodActions): Notice[] {
  const { data, clock, weekStart } = food
  const { today } = clock
  const tomorrow = addDays(today, 1)
  const soon = [...slotsOf(data, today, clock), ...slotsOf(data, tomorrow, clock)]
  // Se a semana vira amanhã, a lista de amanhã é outra.
  const weeks = [...new Set([today, tomorrow].map((day) => weekOf(day, weekStart)))]
  const shopping: ShopItem[] = weeks.flatMap((week) => weekView(food, week).list)
  const notices = insights({ slots: [], soon, shopping, ready: null, clock }).flatMap(
    ({ key, text, detail, action }): Notice[] => {
      if (action?.does.to === 'list') {
        const day = key.slice('list:'.length)
        const to = `/alimentacao?semana=${weekOf(day, weekStart)}&compras=1`
        return [{ key, text, detail, day, action: { label: action.label, to } }]
      }
      if (action?.does.to !== 'thawed') return []
      const { slot } = action.does
      const run = () => {
        actions.setThawed(slot, true)
        toast({
          message: 'Fora do congelador',
          detail: slot.name,
          tone: 'success',
          actions: [{ label: 'Desfazer', onClick: () => actions.setThawed(slot, false) }],
        })
      }
      return [{ key, text, detail, day: today, action: { label: action.label, run } }]
    },
  )
  // É uma ida ao mercado só: vale a lista do dia mais próximo.
  const list = notices.find(({ key }) => key.startsWith('list:'))
  return notices.filter((notice) => notice === list || !notice.key.startsWith('list:'))
}
