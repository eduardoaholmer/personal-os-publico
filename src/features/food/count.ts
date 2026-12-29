import { isSeasoning } from './aisles'
import { type Book, type Dish, type Entry, type Ingredient, type Nums } from './types'

/** Uma conta: os números e o que ficou de fora deles. `missing` > 0: é um mínimo. */
export type Count = { nums: Nums; missing: number }

export const ZERO: Nums = [0, 0, 0, 0]
export const plus = (a: Nums, b: Nums): Nums => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]]
const times = (nums: Nums, by: number) => nums.map((n) => n * by) as Nums

export function countItem(item: Ingredient, book: Book): Nums | null {
  const per100 = book.get(item.food)?.per100
  return per100 && item.grams ? times(per100, item.grams / 100) : null
}

/** Soma dos ingredientes. Nulo: nenhum tem valor e quantidade, então não há conta. */
export function countItems(items: Ingredient[], book: Book): Count | null {
  let nums = ZERO
  let counted = 0
  let missing = 0
  for (const item of items) {
    const each = countItem(item, book)
    if (each) {
      nums = plus(nums, each)
      counted += 1
    } else if (!isSeasoning(item.name)) missing += 1
  }
  return counted ? { nums, missing } : null
}

export function countDish(dish: Pick<Dish, 'items' | 'servings'>, book: Book, portions = 1): Count | null {
  const all = countItems(dish.items, book)
  return all && { ...all, nums: times(all.nums, portions / dish.servings) }
}

/**
 * A conta de uma refeição. Comida: a que foi guardada na hora, mesmo que o prato mude depois.
 * No plano: a do prato de agora. Nulo é "sem conta", nunca zero.
 */
export function countEntry(entry: Entry, dish: Dish | null, book: Book): Count | null {
  if (entry.eaten_at || entry.kcal !== null)
    return entry.kcal === null
      ? null
      : {
          nums: [entry.kcal, entry.protein ?? 0, entry.carbs ?? 0, entry.fat ?? 0],
          missing: Number(entry.partial),
        }
  if (dish) return countDish(dish, book, entry.portions)
  return entry.items ? countItems(entry.items, book) : null
}

/** Os campos que congelam a conta ao marcar que comeu. */
export function frozen(count: Count | null) {
  const round = (n: number) => Math.round(n * 10) / 10
  if (!count) return { kcal: null, protein: null, carbs: null, fat: null, partial: false }
  const [kcal, protein, carbs, fat] = count.nums
  return {
    kcal: round(kcal),
    protein: round(protein),
    carbs: round(carbs),
    fat: round(fat),
    partial: count.missing > 0,
  }
}
