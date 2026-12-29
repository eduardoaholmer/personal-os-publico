import { aisleOf, groupOf } from './aisles'
import { CATEGORY_AISLE, CATEGORY_GROUP } from './data/aisles'
import { COMMON } from './data/common'
import taco from './data/taco.json'
import { type Book, type Food, type Ingredient, type Match, type OwnFood } from './types'
import { stem, words } from './words'

/**
 * A tabela de alimentos: TACO (valores por 100 g) com as medidas caseiras do IBGE, os nomes do dia
 * a dia e o que a pessoa copiou de rótulos. Pesa uns 40 KB: chega por `useBook`, só onde precisa.
 * Importar daqui puxa a tabela inteira, mesmo que seja só um tipo; os tipos moram em `types.ts`.
 */
type Row = [number, string, number, number | null, number | null, number | null, number | null, number[]?]

/** Estado e preparo não importam na hora de comprar. */
const STATE =
  /^(?:cozid|cru|assad|frit|grelhad|refogad|sem |com |drenad|infusão|inteir|congelad|fresc|moíd.*cozid|sauté)/

const common = new Map(COMMON.map((c) => [c[0], c]))

const TABLE: Food[] = (taco.foods as Row[]).map(([id, raw, category, kcal, protein, carbs, fat, units]) => {
  const parts = raw.split(', ')
  const known = common.get(id)
  const name = known?.[1] ?? parts.join(' ')
  const buy = known ? (known[3] ?? known[1]) : parts.filter((p, i) => i === 0 || !STATE.test(p)).join(' ')
  const pairs: Food['units'] = []
  for (let i = 0; units && i < units.length; i += 2)
    pairs.push([taco.units[units[i] ?? 0] ?? '', units[i + 1] ?? 0])
  return {
    id: `taco:${id}`,
    name,
    buy,
    per100: kcal === null ? null : [kcal, protein ?? 0, carbs ?? 0, fat ?? 0],
    units: pairs,
    aisle: aisleOf(buy, CATEGORY_AISLE[category]),
    // "Tapioca com manteiga" é tapioca.
    group: CATEGORY_GROUP[category] ?? groupOf(name.split(' com ')[0] ?? name),
    own: false,
  }
})
const byId = new Map(TABLE.map((f) => [f.id, f]))

/** Cada jeito de chamar leva a um alimento só. */
const spoken = new Map<string, Food>()
for (const [id, name, others] of COMMON) {
  const food = byId.get(`taco:${id}`)
  if (food) for (const way of [name, ...(others ? others.split('|') : [])]) spoken.set(stem(way), food)
}
const official = (taco.foods as Row[]).map((row) => ({
  food: byId.get(`taco:${row[0]}`) as Food,
  words: words(row[1]),
}))
for (const { food, words: list } of official)
  if (!spoken.has(list.join(' '))) spoken.set(list.join(' '), food)
const everyday = [...spoken].filter(([, f]) => common.has(Number(f.id.slice(5))))

export function ownFood(row: OwnFood): Food {
  const per = 100 / row.portion_g
  return {
    id: `own:${row.id}`,
    name: row.name,
    buy: row.name,
    per100: [row.kcal * per, row.protein * per, row.carbs * per, row.fat * per],
    units: [['porção', row.portion_g]],
    aisle: aisleOf(row.name),
    group: groupOf(row.name),
    own: true,
  }
}

const has = (list: string[], asked: string[]) => asked.every((q) => list.some((w) => w.startsWith(q)))

export function createBook(rows: OwnFood[]): Book {
  const own = rows.map((row) => ({ food: ownFood(row), words: words(row.name) }))
  const mine = new Map(own.map((o) => [o.food.id, o.food]))

  const get = (id: string | null | undefined): Food | undefined =>
    id ? (byId.get(id) ?? mine.get(id)) : undefined

  const exact = (text: string) => own.find((o) => o.words.join(' ') === text)?.food ?? spoken.get(text)

  /** Do rótulo primeiro, depois os nomes do dia a dia, depois a tabela inteira. */
  function search(query: string, limit = 6): Food[] {
    const asked = words(query)
    if (!asked.length) return []
    const text = asked.join(' ')
    const found = new Set<Food>()
    const known = exact(text)
    if (known) found.add(known)
    for (const o of own) if (has(o.words, asked)) found.add(o.food)
    const near = everyday
      .filter(([way]) => has(way.split(' '), asked))
      .sort(
        (a, b) => Number(b[0].startsWith(text)) - Number(a[0].startsWith(text)) || a[0].length - b[0].length,
      )
    for (const [, food] of near) found.add(food)
    const rest = official
      .filter((o) => has(o.words, asked))
      .sort(
        (a, b) =>
          Number(b.words[0] === asked[0]) - Number(a.words[0] === asked[0]) ||
          a.words.length - b.words.length,
      )
    for (const o of rest) found.add(o.food)
    return [...found].slice(0, limit)
  }

  /**
   * O alimento de um nome. Só escolhe sozinho quando o nome é conhecido ou quando todos os
   * candidatos têm quase as mesmas calorias; senão, deixa a pessoa dizer qual é.
   */
  function match(name: string): Match {
    const known = exact(stem(name))
    const options = search(name, 8)
    if (known) return { food: known, options }
    const kcals = options.map((f) => f.per100?.[0] ?? Infinity)
    const close = options.length > 0 && Math.max(...kcals) <= Math.min(...kcals) * 1.15
    if (close) return { food: options[0] ?? null, options }
    const [first] = words(name)
    return { food: null, options: options.length || !first ? options : search(first, 6) }
  }

  const buyName = (item: Pick<Ingredient, 'name' | 'food'>) => get(item.food)?.buy ?? item.name

  return { get, search, match, buyName, knows: (name: string) => Boolean(exact(stem(name))) }
}
