import { type Tables } from '@/lib/database.types'
import { addDays, localDateKey } from '@/lib/dates'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { alive } from './logic'
import { type Dish, type Entry, type Grocery, type Meal, type OwnFood } from './types'

export const mealsKey = ['food_meals'] as const
export const dishesKey = ['food_dishes'] as const
export const ownKey = ['food_items'] as const
export const entriesKey = ['food_entries'] as const
export const groceriesKey = ['food_groceries'] as const

/** Quanto do plano antigo a tela carrega. O resto continua guardado na conta. */
export const HISTORY_DAYS = 400
export const historyStart = () => addDays(localDateKey(new Date()), -HISTORY_DAYS)

export async function fetchMeals(): Promise<Meal[]> {
  const { data, error } = await getSupabase().from('food_meals').select('*').is('deleted_at', null)
  if (error) throw error
  return alive(await overlay('food_meals', data as unknown as Meal[], (p) => newMealRow(p as NewMeal)))
}

/** Com os apagados: uma refeição antiga pode ser de um prato que não existe mais. */
export async function fetchDishes(): Promise<Dish[]> {
  const { data, error } = await getSupabase().from('food_dishes').select('*')
  if (error) throw error
  return overlay('food_dishes', data as unknown as Dish[], (p) => newDishRow(p as NewDish))
}

export async function fetchOwnFoods(): Promise<OwnFood[]> {
  const { data, error } = await getSupabase().from('food_items').select('*').is('deleted_at', null)
  if (error) throw error
  return alive(await overlay('food_items', data, (p) => newOwnRow(p as NewOwnFood)))
}

export async function fetchEntries(): Promise<Entry[]> {
  const since = historyStart()
  const data = await fetchAll<Tables<'food_entries'>>((from, to) =>
    getSupabase()
      .from('food_entries')
      .select('*')
      .is('deleted_at', null)
      .gte('day', since)
      .order('day', { ascending: false })
      .order('id')
      .range(from, to),
  )
  return alive(await overlay('food_entries', data as unknown as Entry[], (p) => newEntryRow(p as NewEntry)))
}

/** As marcas das últimas semanas e o que vale sempre. */
export async function fetchGroceries(): Promise<Grocery[]> {
  const since = addDays(localDateKey(new Date()), -35)
  const { data, error } = await getSupabase()
    .from('food_groceries')
    .select('*')
    .is('deleted_at', null)
    .or(`week.is.null,week.gte.${since}`)
  if (error) throw error
  return alive(await overlay('food_groceries', data, (p) => newGroceryRow(p as NewGrocery)))
}

type Stamps = 'user_id' | 'created_at' | 'updated_at' | 'deleted_at'
type Optional<T, K extends keyof T> = Omit<T, K | Stamps> & Partial<Pick<T, K>>

export type NewMeal = Optional<Meal, 'hidden'>
export type MealPatch = Partial<Omit<Meal, 'id' | Exclude<Stamps, 'deleted_at'>>>
export type NewDish = Omit<Dish, Stamps>
export type DishPatch = Partial<Omit<Dish, 'id' | Exclude<Stamps, 'deleted_at'>>>
export type NewOwnFood = Omit<OwnFood, Stamps>
export type OwnFoodPatch = Partial<Omit<OwnFood, 'id' | Exclude<Stamps, 'deleted_at'>>>
export type NewEntry = Optional<
  Entry,
  | 'place'
  | 'dish_id'
  | 'items'
  | 'portions'
  | 'eaten_at'
  | 'kcal'
  | 'protein'
  | 'carbs'
  | 'fat'
  | 'partial'
  | 'thawed_at'
>
export type EntryPatch = Partial<Omit<Entry, 'id' | Exclude<Stamps, 'deleted_at'>>>
export type NewGrocery = Optional<Grocery, 'amount' | 'section' | 'got' | 'manual'>
export type GroceryPatch = Partial<Pick<Grocery, 'got' | 'manual' | 'section' | 'amount' | 'deleted_at'>>

const stamps = () => {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now }
}

/** Os registros completos como o banco os criaria. Servem à tela otimista. */
export const newMealRow = (meal: NewMeal): Meal => ({ ...stamps(), hidden: false, ...meal })
export const newDishRow = (dish: NewDish): Dish => ({ ...stamps(), ...dish })
export const newOwnRow = (food: NewOwnFood): OwnFood => ({ ...stamps(), ...food })
export const newEntryRow = (entry: NewEntry): Entry => ({
  ...stamps(),
  place: 'home',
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
  ...entry,
})
export const newGroceryRow = (row: NewGrocery): Grocery => ({
  ...stamps(),
  amount: null,
  section: null,
  got: false,
  manual: false,
  ...row,
})

export const insertMeal = (meal: NewMeal) => queueInsert('food_meals', meal)
export const patchMeal = (id: string, patch: MealPatch) => queueUpdate('food_meals', id, patch)
export const insertDish = (dish: NewDish) => queueInsert('food_dishes', dish)
export const patchDish = (id: string, patch: DishPatch) => queueUpdate('food_dishes', id, patch)
export const insertOwnFood = (food: NewOwnFood) => queueInsert('food_items', food)
export const patchOwnFood = (id: string, patch: OwnFoodPatch) => queueUpdate('food_items', id, patch)
export const insertEntry = (entry: NewEntry) => queueInsert('food_entries', entry)
export const patchEntry = (id: string, patch: EntryPatch) => queueUpdate('food_entries', id, patch)
export const insertGrocery = (row: NewGrocery) => queueInsert('food_groceries', row)
export const patchGrocery = (id: string, patch: GroceryPatch) => queueUpdate('food_groceries', id, patch)
