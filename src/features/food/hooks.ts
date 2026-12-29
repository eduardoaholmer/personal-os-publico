import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { toast } from '@/components/ui'
import { preferencesOf, useProfile, useTimeZone, useUpdateProfile, useWeekStart } from '@/features/profile'
import { addDays, localDateKey, localTime } from '@/lib/dates'
import { useOnline } from '@/lib/sync/useOnline'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  dishesKey,
  entriesKey,
  type DishPatch,
  type EntryPatch,
  fetchDishes,
  fetchEntries,
  fetchGroceries,
  fetchMeals,
  fetchOwnFoods,
  groceriesKey,
  type GroceryPatch,
  insertDish,
  insertEntry,
  insertGrocery,
  insertMeal,
  insertOwnFood,
  type MealPatch,
  mealsKey,
  type NewDish,
  newDishRow,
  type NewEntry,
  newEntryRow,
  type NewGrocery,
  newGroceryRow,
  type NewMeal,
  newMealRow,
  type NewOwnFood,
  newOwnRow,
  type OwnFoodPatch,
  ownKey,
  patchDish,
  patchEntry,
  patchGrocery,
  patchMeal,
  patchOwnFood,
} from './api'
import { countEntry, frozen } from './count'
import { mealName } from './labels'
import { alive, type Clock, type FoodData, type Slot, slotsOf, weekDays, weekOf } from './logic'
import { mealItems } from './readiness'
import { groceryKey, pantryOf, shoppingList, type ShopItem } from './shopping'
import {
  type Book,
  type Dish,
  type Entry,
  type Goal,
  type Grocery,
  type Ingredient,
  type Meal,
  type OwnFood,
  type Place,
} from './types'
import { useBook } from './useBook'
import { capital } from './words'

const NOTHING: never[] = []
const NO_GOAL: Goal = { kcal: null, protein: null, carbs: null, fat: null }

/** Tudo de Alimentação: os dados, a tabela, o relógio e a meta. */
export function useFood() {
  const timeZone = useTimeZone()
  const weekStart = useWeekStart()
  const now = useNow()
  const online = useOnline()
  const today = localDateKey(now, timeZone)
  const time = localTime(now, timeZone)
  const clock = useMemo<Clock>(() => ({ today, time }), [today, time])

  const meals = useQuery({ queryKey: mealsKey, queryFn: fetchMeals })
  const dishes = useQuery({ queryKey: dishesKey, queryFn: fetchDishes })
  const own = useQuery({ queryKey: ownKey, queryFn: fetchOwnFoods })
  const entries = useQuery({ queryKey: entriesKey, queryFn: fetchEntries })
  const groceries = useQuery({ queryKey: groceriesKey, queryFn: fetchGroceries })
  const profile = useProfile()
  const preferences = preferencesOf(profile.data)

  const data = useMemo<FoodData>(
    () => ({
      meals: meals.data ?? NOTHING,
      dishes: dishes.data ?? NOTHING,
      own: alive(own.data ?? NOTHING),
      entries: entries.data ?? NOTHING,
      groceries: groceries.data ?? NOTHING,
    }),
    [meals.data, dishes.data, own.data, entries.data, groceries.data],
  )
  const table = useBook(data.own)
  const pantry = useMemo(() => pantryOf(data.groceries), [data.groceries])
  const dayOf = useCallback((iso: string) => localDateKey(new Date(iso), timeZone), [timeZone])
  const queries = [meals, dishes, own, entries, groceries]
  return {
    data,
    book: table.book,
    pantry,
    clock,
    weekStart,
    online,
    dayOf,
    goal: { ...NO_GOAL, ...preferences.food_goal } as Goal,
    showCounts: !preferences.food_counts_hidden,
    ready: queries.every((q) => q.data) && Boolean(table.book),
    isPending: queries.some((q) => q.isPending),
    isError: queries.some((q) => q.isError && !q.data) || table.failed,
    refetch: () => {
      for (const query of queries) void query.refetch()
      if (table.failed) table.retry()
    },
  }
}
export type Food = ReturnType<typeof useFood>
/** Com tudo carregado: a tabela existe. */
export type ReadyFood = Omit<Food, 'book'> & { book: Book }

/** Uma semana pronta para a tela: as refeições de cada dia e a lista que sai delas. */
export function weekView(food: ReadyFood, start: string) {
  const { data, clock, pantry, book } = food
  const days = weekDays(start)
  const slots = days.flatMap((day) => slotsOf(data, day, clock))
  const list = shoppingList(data, slots, { week: start, today: clock.today, pantry, book })
  return { start, days, slots, list }
}
export type WeekView = ReturnType<typeof weekView>

/** O que se escreve numa refeição. */
export type Plan = {
  place: Exclude<Place, 'skipped'>
  name: string
  dish?: Dish | null
  items?: Ingredient[] | null
  portions?: number
}
/** A conta que a pessoa disse: um número ou, nulo, sem conta. */
type Known = { kcal: number | null }

const CLEAN = {
  dish_id: null,
  items: null,
  portions: 1,
  eaten_at: null,
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  partial: false,
  thawed_at: null,
}
const now = () => new Date().toISOString()

export function useFoodActions({ data, book, weekStart }: Food) {
  const entries = useRows<Entry, NewEntry, EntryPatch>({
    key: entriesKey,
    toRow: newEntryRow,
    insert: insertEntry,
    patch: patchEntry,
  })
  const dishes = useRows<Dish, NewDish, DishPatch>({
    key: dishesKey,
    toRow: newDishRow,
    insert: insertDish,
    patch: patchDish,
  })
  const own = useRows<OwnFood, NewOwnFood, OwnFoodPatch>({
    key: ownKey,
    toRow: newOwnRow,
    insert: insertOwnFood,
    patch: patchOwnFood,
  })
  const meals = useRows<Meal, NewMeal, MealPatch>({
    key: mealsKey,
    toRow: newMealRow,
    insert: insertMeal,
    patch: patchMeal,
  })
  const groceries = useRows<Grocery, NewGrocery, GroceryPatch>({
    key: groceriesKey,
    toRow: newGroceryRow,
    insert: insertGrocery,
    patch: patchGrocery,
  })
  const profile = useUpdateProfile()

  /** Grava na refeição: muda o que já existe ou cria. Devolve o id. */
  function write(slot: Pick<Slot, 'day' | 'meal' | 'entry'>, fields: EntryPatch & { name: string }): string {
    if (slot.entry) {
      entries.update.mutate({ id: slot.entry.id, patch: fields })
      return slot.entry.id
    }
    const id = crypto.randomUUID()
    entries.create.mutate({ id, day: slot.day, meal_id: slot.meal.id, ...fields })
    return id
  }
  /** Volta a refeição para como estava antes. */
  function restore(slot: Slot, id: string) {
    const { entry } = slot
    if (!entry) {
      entries.update.mutate({ id, patch: { deleted_at: now() } })
      return
    }
    const before = Object.fromEntries(
      Object.entries(entry).filter(([key]) => !['id', 'user_id', 'created_at', 'updated_at'].includes(key)),
    ) as EntryPatch
    entries.update.mutate({ id: entry.id, patch: before })
  }
  const undoable = (message: string, slot: Slot, id: string, tone: 'success' | 'neutral' = 'neutral') =>
    toast({
      message,
      detail: slot.name || undefined,
      tone,
      actions: [{ label: 'Desfazer', onClick: () => restore(slot, id) }],
    })

  const planFields = (plan: Plan): EntryPatch & { name: string } => ({
    ...CLEAN,
    place: plan.place,
    name: plan.name.trim().slice(0, 120),
    dish_id: plan.dish?.id ?? null,
    items: plan.items?.length ? plan.items.slice(0, 60) : null,
    portions: plan.portions ?? 1,
  })

  /** Põe no plano uma ou mais refeições, cada uma com o seu, e um "Desfazer" só. */
  function fill(list: Array<{ slot: Slot; what: Plan }>, message: string, detail?: string) {
    const done = list.map(({ slot, what }) => ({ slot, id: write(slot, planFields(what)) }))
    toast({
      message,
      detail,
      tone: 'success',
      actions: [{ label: 'Desfazer', onClick: () => done.forEach(({ slot, id }) => restore(slot, id)) }],
    })
  }

  /** Leva uma refeição para outro lugar da semana; se já houver algo lá, as duas trocam. */
  function move(from: Slot, to: Slot) {
    const planOf = (slot: Slot): Plan | null =>
      slot.entry && {
        place: slot.entry.place === 'skipped' ? 'home' : slot.entry.place,
        name: slot.name,
        dish: slot.dish,
        items: slot.entry.items,
        portions: slot.entry.portions,
      }
    const going = planOf(from)
    const coming = planOf(to)
    if (!going || !from.entry) return
    const id = write(to, planFields(going))
    if (coming) write(from, planFields(coming))
    else entries.update.mutate({ id: from.entry.id, patch: { deleted_at: now() } })
    toast({
      message: coming ? 'Refeições trocadas' : 'Refeição mudou de lugar',
      detail: from.name,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            restore(from, from.entry?.id ?? '')
            restore(to, id)
          },
        },
      ],
    })
  }

  /** Marca que comeu e guarda a conta daquele momento. */
  function eat(slot: Slot, what?: Plan, known?: Known) {
    const base = what
      ? planFields(what)
      : slot.entry && { name: slot.name, place: slot.entry.place, portions: slot.entry.portions }
    if (!base || !book) return
    const dish = what ? (what.dish ?? null) : slot.dish
    const entry = newEntryRow({
      id: '',
      day: slot.day,
      meal_id: slot.meal.id,
      ...(what ? {} : { items: slot.entry?.items }),
      ...base,
    })
    const count = known
      ? { kcal: known.kcal, protein: null, carbs: null, fat: null, partial: false }
      : frozen(countEntry(entry, dish, book))
    const id = write(slot, { ...base, ...count, eaten_at: now() })
    undoable(`${capital(mealName(slot))}: marcado`, { ...slot, name: slot.name || base.name }, id, 'success')
  }

  /** Várias de uma vez, com um "Desfazer" só. */
  function eatAll(slots: Slot[]) {
    if (!book) return
    const at = now()
    for (const slot of slots)
      if (slot.entry)
        entries.update.mutate({
          id: slot.entry.id,
          patch: { name: slot.name, eaten_at: at, ...frozen(countEntry(slot.entry, slot.dish, book)) },
        })
    toast({
      message: `${slots.length === 1 ? 'Refeição marcada' : `${slots.length} refeições marcadas`}`,
      tone: 'success',
      actions: [
        { label: 'Desfazer', onClick: () => slots.forEach((s) => s.entry && restore(s, s.entry.id)) },
      ],
    })
  }

  function skip(slot: Slot) {
    const id = write(slot, {
      ...CLEAN,
      place: 'skipped',
      name: 'Não comi',
      eaten_at: now(),
      kcal: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    })
    undoable(`${capital(mealName(slot))}: não comi`, slot, id)
  }

  /**
   * Muda só onde se come. Fora de casa não há prato ligado: ficam o nome e os alimentos, já na
   * quantidade. De volta em casa, o prato de mesmo nome se liga de novo.
   */
  function setPlace(slot: Slot, place: Plan['place']) {
    const { entry } = slot
    if (!entry || entry.place === place) return
    const patch: EntryPatch = { place }
    if (place === 'out' && entry.dish_id) {
      const items = mealItems(slot)
      Object.assign(patch, {
        dish_id: null,
        name: slot.name,
        items: items.length ? items : null,
        portions: 1,
      })
    } else if (place !== 'out' && !entry.dish_id) {
      const dish = alive(data.dishes).find((d) => d.name === entry.name)
      if (dish) Object.assign(patch, { dish_id: dish.id, items: null })
    }
    entries.update.mutate({ id: entry.id, patch })
  }
  const setPortions = ({ entry }: Slot, portions: number) => {
    if (entry) entries.update.mutate({ id: entry.id, patch: { portions } })
  }

  /** Volta para o plano, sem a conta guardada. O que foi pulado sai de vez. */
  function uneat(slot: Slot) {
    if (!slot.entry) return
    if (slot.entry.place === 'skipped') return clear(slot)
    entries.update.mutate({
      id: slot.entry.id,
      patch: { eaten_at: null, kcal: null, protein: null, carbs: null, fat: null, partial: false },
    })
  }

  /** Tira do plano. Dois aparelhos podem ter escrito a mesma refeição: saem todas. */
  function clear(slot: Slot) {
    const same = data.entries.filter((e) => !e.deleted_at && e.day === slot.day && e.meal_id === slot.meal.id)
    const deleted_at = now()
    for (const e of same) entries.update.mutate({ id: e.id, patch: { deleted_at } })
    toast({
      message: 'Saiu do plano',
      detail: slot.name || undefined,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            for (const e of same) entries.update.mutate({ id: e.id, patch: { deleted_at: null } })
          },
        },
      ],
    })
  }

  const setThawed = (slot: Slot, done: boolean) => {
    if (slot.entry) entries.update.mutate({ id: slot.entry.id, patch: { thawed_at: done ? now() : null } })
  }

  // Compras ------------------------------------------------------------------------------

  function setRow(week: string | null, item: { key: string; name: string }, patch: GroceryPatch) {
    const rows = data.groceries.filter((r) => !r.deleted_at && r.week === week && r.key === item.key)
    if (rows.length) for (const row of rows) groceries.update.mutate({ id: row.id, patch })
    else {
      const { got, manual, section, amount } = patch
      groceries.create.mutate({
        id: crypto.randomUUID(),
        week,
        key: item.key,
        name: item.name,
        got: got ?? false,
        manual: manual ?? false,
        section: section ?? null,
        amount: amount ?? null,
      })
    }
  }

  /** "Comprei" e "já tenho" são o mesmo toque, e valem para a semana. Acabar o que sempre se tem vale até avisar. */
  function setGot(week: string, item: Pick<ShopItem, 'key' | 'name'>, got: boolean) {
    const rows = data.groceries.filter((r) => !r.deleted_at && r.key === item.key)
    if (!got && rows.some((r) => r.week === null && r.got)) setAlways(item, false)
    if (got || rows.some((r) => r.week === week)) setRow(week, item, { got })
  }

  /** "Sempre tenho" tira o item das listas até a pessoa desmarcar. */
  function setAlways(item: { key: string; name: string }, always: boolean) {
    setRow(null, item, { got: always })
    toast({
      message: always ? `Você sempre tem: ${item.name}` : `${item.name} volta para a lista`,
      actions: [{ label: 'Desfazer', onClick: () => setRow(null, item, { got: !always }) }],
    })
  }
  const setAisle = (item: ShopItem, section: string) => setRow(null, item, { section })

  function addItem(week: string, text: string) {
    const name = text.trim().slice(0, 80)
    if (!name) return
    setRow(week, { key: groceryKey(name), name }, { manual: true, got: false })
  }
  const removeItem = (week: string, item: ShopItem) =>
    setRow(week, item, { manual: false, deleted_at: now() })

  // Pratos, rótulos e refeições --------------------------------------------------------------

  function saveDish(row: Dish | null, fields: Omit<NewDish, 'id'>): Dish {
    if (row) {
      dishes.update.mutate({ id: row.id, patch: fields })
      return { ...row, ...fields }
    }
    const dish = { id: crypto.randomUUID(), ...fields }
    dishes.create.mutate(dish)
    return newDishRow(dish)
  }
  function removeDish(dish: Dish) {
    dishes.update.mutate({ id: dish.id, patch: { deleted_at: now() } })
    toast({
      message: 'Prato apagado',
      detail: dish.name,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => dishes.update.mutate({ id: dish.id, patch: { deleted_at: null } }),
        },
      ],
    })
  }
  function saveOwn(row: OwnFood | null, fields: Omit<NewOwnFood, 'id'>): string {
    const id = row?.id ?? crypto.randomUUID()
    if (row) own.update.mutate({ id, patch: fields })
    else own.create.mutate({ id, ...fields })
    return id
  }
  function saveMeal(
    row: Meal | null,
    fields: Pick<Meal, 'name' | 'at_time' | 'icon' | 'position' | 'hidden'>,
  ) {
    if (row) meals.update.mutate({ id: row.id, patch: fields })
    else meals.create.mutate({ id: crypto.randomUUID(), ...fields })
  }

  const saveGoal = (goal: Goal, showCounts: boolean) =>
    profile.mutate({ preferences: { food_goal: goal, food_counts_hidden: !showCounts } })

  return {
    fill,
    setPlace,
    setPortions,
    move,
    eat,
    eatAll,
    skip,
    uneat,
    clear,
    setThawed,
    setGot,
    setAlways,
    setAisle,
    addItem,
    removeItem,
    saveDish,
    removeDish,
    saveOwn,
    saveMeal,
    saveGoal,
    weekOfDay: (day: string) => weekOf(day, weekStart),
    nextWeek: (start: string) => addDays(start, 7),
  }
}
export type FoodActions = ReturnType<typeof useFoodActions>
