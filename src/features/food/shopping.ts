import { aisleOf, isFree } from './aisles'
import { type Aisle, AISLES } from './data/aisles'
import { alive, type FoodData, type Slot } from './logic'
import { amountText } from './phrase'
import { type Book, type Dish, type Grocery, type Ingredient } from './types'
import { capital, stem } from './words'

/**
 * A lista sai do plano: os ingredientes dos pratos que ainda vão ser feitos em casa. O que se
 * marca vale para a semana; o básico, "sempre tenho", vale até a pessoa desmarcar.
 */
export type ShopItem = {
  key: string
  name: string
  amount: string
  aisle: Aisle
  got: boolean
  /** Primeiro dia em que faz falta. Nulo: foi acrescentado à mão. */
  day: string | null
  /** Pratos que pedem o item. */
  uses: string[]
  /** As refeições que pedem, da mais próxima para a mais longe. */
  meals: Slot[]
}

export const groceryKey = (name: string) => (stem(name) || name.trim().toLowerCase()).slice(0, 80)

const rowsOf = (rows: Grocery[], week: string | null, key: string) =>
  rows.filter((r) => !r.deleted_at && r.week === week && r.key === key)

export type Pantry = {
  always: (key: string) => boolean
  got: (week: string, key: string) => boolean
  aisle: (key: string) => Aisle | null
}

export function pantryOf(groceries: Grocery[]): Pantry {
  const rows = alive(groceries)
  return {
    always: (key) => rowsOf(rows, null, key).some((r) => r.got),
    got: (week, key) => rowsOf(rows, week, key).some((r) => r.got),
    aisle: (key) => {
      const saved = rowsOf(rows, null, key).findLast((r) => r.section)?.section
      return AISLES.find((a) => a === saved) ?? null
    },
  }
}

const has = (pantry: Pantry, week: string, key: string) => pantry.always(key) || pantry.got(week, key)

/** Se o ingrediente ainda não está em casa naquela semana. */
export function lacksIn(week: string, pantry: Pantry, book: Book) {
  return (item: Pick<Ingredient, 'name' | 'food'>) => {
    const name = book.buyName(item)
    return !isFree(name) && !has(pantry, week, groceryKey(name))
  }
}

/** O que falta em casa para fazer o prato, com o nome de comprar. */
export function missingFor(dish: Dish, week: string, pantry: Pantry, book: Book): string[] {
  const names = dish.items.filter(lacksIn(week, pantry, book)).map((item) => book.buyName(item))
  return [...new Map(names.map((name) => [groceryKey(name), name])).values()]
}

const COUNTABLE = ['unidade', 'filé', 'bife', 'gomo', 'lata', 'garrafa']

/** Soma as quantidades iguais ("4", "2 filés"); medidas diferentes viram peso; sem peso, nada. */
function total(items: Ingredient[]): string {
  const [first] = items
  if (!first || items.some((i) => !i.qty)) return ''
  const sum = (field: 'qty' | 'grams') => items.reduce((all, i) => all + (i[field] ?? 0), 0)
  if (COUNTABLE.includes(first.unit ?? '') && items.every((i) => i.unit === first.unit)) {
    // Ninguém compra meia cenoura. A folga engole o erro de conta de 1/3 + 1/3 + 1/3.
    const qty = Math.ceil(sum('qty') - 0.01)
    return first.unit === 'unidade' ? String(qty) : amountText({ unit: first.unit, qty })
  }
  if (items.some((i) => !i.grams)) return ''
  return amountText({ unit: items.every((i) => i.unit === 'ml') ? 'ml' : 'g', qty: Math.round(sum('grams')) })
}

/** A lista de uma semana, do que falta primeiro para o que falta depois. */
export function shoppingList(
  data: FoodData,
  slots: Slot[],
  { week, today, pantry, book }: { week: string; today: string; pantry: Pantry; book: Book },
): ShopItem[] {
  const found = new Map<string, Omit<ShopItem, 'amount'> & { items: Ingredient[] }>()
  const ahead = slots
    .filter((s) => s.day >= today && s.status !== 'done' && s.entry?.place === 'home' && s.dish)
    .sort((a, b) => a.day.localeCompare(b.day) || a.meal.at_time.localeCompare(b.meal.at_time))
  for (const slot of ahead) {
    const { day, dish, entry } = slot
    for (const item of dish?.items ?? []) {
      const name = book.buyName(item)
      const key = groceryKey(name)
      if (isFree(name) || pantry.always(key)) continue
      const row = found.get(key) ?? {
        key,
        name,
        aisle: pantry.aisle(key) ?? book.get(item.food)?.aisle ?? aisleOf(name),
        got: pantry.got(week, key),
        day,
        uses: [],
        meals: [],
        items: [],
      }
      const share = (entry?.portions ?? 1) / (dish?.servings ?? 1)
      row.items.push({
        ...item,
        qty: item.qty && item.qty * share,
        grams: item.grams && item.grams * share,
      })
      if (dish && !row.uses.includes(dish.name)) row.uses.push(dish.name)
      if (row.meals.at(-1) !== slot) row.meals.push(slot)
      found.set(key, row)
    }
  }
  const list: ShopItem[] = [...found.values()].map(({ items, ...row }) => ({ ...row, amount: total(items) }))
  for (const row of alive(data.groceries)) {
    if (row.week !== week || !row.manual || list.some((i) => i.key === row.key)) continue
    list.push({
      key: row.key,
      name: capital(row.name),
      amount: row.amount ?? '',
      aisle: pantry.aisle(row.key) ?? aisleOf(row.name),
      got: pantry.got(week, row.key),
      day: null,
      uses: [],
      meals: [],
    })
  }
  return list
}

/** Os itens por corredor, na ordem do mercado; o que já foi marcado desce. */
export function byAisle(list: ShopItem[]): Array<{ aisle: Aisle; items: ShopItem[] }> {
  return AISLES.map((aisle) => ({
    aisle,
    items: list
      .filter((i) => i.aisle === aisle)
      .sort((a, b) => Number(a.got) - Number(b.got) || a.name.localeCompare(b.name, 'pt-BR')),
  })).filter((group) => group.items.length)
}

/** O básico que a pessoa disse que sempre tem. */
export function basics(groceries: Grocery[]): Array<{ key: string; name: string }> {
  const seen = new Map<string, string>()
  for (const r of alive(groceries)) if (r.week === null && r.got) seen.set(r.key, r.name)
  return [...seen].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
