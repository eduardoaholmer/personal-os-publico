import { type Tables } from '@/lib/database.types'

import { type Aisle } from './data/aisles'

/** Um ingrediente de um prato, ou um alimento do que se comeu fora. */
export type Ingredient = {
  name: string
  /** `taco:3` (tabela), `own:<id>` (rótulo) ou nulo: não está em nenhum dos dois. */
  food: string | null
  qty: number | null
  /** `g`, `ml` ou uma medida caseira. Nulo: a quantidade não foi entendida. */
  unit: string | null
  /** Peso total. Nulo: não entra na conta. */
  grams: number | null
}

export type MealIcon = 'cafe' | 'prato' | 'fruta' | 'lua'
export type Meal = Omit<Tables<'food_meals'>, 'icon'> & { icon: MealIcon }
export type Dish = Omit<Tables<'food_dishes'>, 'items'> & { items: Ingredient[] }
/** skipped: não comeu; conta zero, que é diferente de não ter conta. */
export type Place = 'home' | 'out' | 'leftover' | 'skipped'
export type Entry = Omit<Tables<'food_entries'>, 'items' | 'place'> & {
  items: Ingredient[] | null
  place: Place
}
export type OwnFood = Tables<'food_items'>
export type Grocery = Tables<'food_groceries'>

/** Calorias, proteína, carboidrato e gordura (em gramas). */
export type Nums = [kcal: number, protein: number, carbs: number, fat: number]
export type Goal = { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }

/** O que a cor da fatia diz: verduras e frutas; carnes, ovos e leite; grãos e pães; o resto. */
export type Group = 'veg' | 'meat' | 'grain' | 'other'

/** Um alimento da tabela ou de um rótulo. */
export type Food = {
  id: string
  name: string
  /** Como aparece na lista de compras. */
  buy: string
  /** Nulo: a tabela não traz as calorias. */
  per100: Nums | null
  units: Array<[unit: string, grams: number]>
  aisle: Aisle
  group: Group
  own: boolean
}
export type Match = {
  food: Food | null
  /** Outros candidatos, para a pessoa escolher. */
  options: Food[]
}
/** A tabela de alimentos com os da pessoa (ver `book.ts`). */
export type Book = {
  get: (id: string | null | undefined) => Food | undefined
  search: (query: string, limit?: number) => Food[]
  match: (name: string) => Match
  buyName: (item: Pick<Ingredient, 'name' | 'food'>) => string
  /** O nome inteiro é um alimento conhecido ("baião de dois"). */
  knows: (name: string) => boolean
}
