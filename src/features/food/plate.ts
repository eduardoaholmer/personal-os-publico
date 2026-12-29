import { groupOf, isSeasoning } from './aisles'
import { groceryKey } from './shopping'
import { type Book, type Group, type Ingredient } from './types'

/**
 * O prato visto de cima: cada fatia é um ingrediente, do tamanho do peso dele. Os ângulos começam no
 * alto e seguem o relógio.
 */
export type Slice = {
  /** O mesmo da lista de compras: acende a fatia de quem está sob o cursor. */
  key: string
  /** Uma palavra só, para caber dentro da fatia. */
  label: string
  group: Group
  from: number
  to: number
  /** Não tem em casa: aparece só o contorno. */
  missing: boolean
}

/** Um fio de azeite também precisa ser visto. */
const LEAST = 0.055
/** Mais que isso não se distingue: os mais leves viram uma fatia só. */
const MOST = 10

/** A cor de um ingrediente: a do alimento da tabela ou, sem ele, a que o nome sugere. */
export const groupIn = (item: Pick<Ingredient, 'name' | 'food'>, book: Book): Group =>
  book.get(item.food)?.group ?? groupOf(item.name)

export const keyIn = (item: Pick<Ingredient, 'name' | 'food'>, book: Book) => groceryKey(book.buyName(item))

/** Os nomes repetidos ganham um número: cada fatia precisa de uma identidade. */
function unique(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    const n = (seen.get(name) ?? 0) + 1
    seen.set(name, n)
    return n > 1 ? `${name}:${n}` : name
  })
}

export function slicesOf(
  items: Ingredient[],
  book: Book,
  lacks: (item: Ingredient) => boolean = () => false,
): Slice[] {
  const solid = items.filter((i) => !isSeasoning(i.name))
  const shown = solid.length ? solid : items
  const known = shown.flatMap((i) => (i.grams ? [i.grams] : []))
  // Sem peso não se sabe o tamanho: entra como o mais leve, para não parecer mais do que é.
  const unknown = known.length ? Math.min(...known) : 1
  const keys = unique(shown.map((i) => keyIn(i, book)))
  let parts = shown.map((item, i) => ({
    key: keys[i] ?? '',
    label: item.name.split(' ')[0] ?? '',
    group: groupIn(item, book),
    grams: item.grams || unknown,
    missing: lacks(item),
  }))
  if (parts.length > MOST) {
    const small = new Set([...parts].sort((a, b) => a.grams - b.grams).slice(0, parts.length - MOST + 1))
    const rest = [...small]
    parts = [
      ...parts.filter((p) => !small.has(p)),
      {
        key: 'outros',
        label: 'Outros',
        group: 'other' as const,
        grams: rest.reduce((sum, p) => sum + p.grams, 0),
        missing: rest.every((p) => p.missing),
      },
    ]
  }
  const total = parts.reduce((sum, p) => sum + p.grams, 0)
  const shares = parts.map((p) => Math.max(LEAST, p.grams / total))
  const turn = shares.reduce((sum, share) => sum + share, 0)
  let from = 0
  return parts.map(({ key, label, group, missing }, i) => {
    const to = i === parts.length - 1 ? 360 : from + ((shares[i] ?? 0) / turn) * 360
    const slice = { key, label, group, missing, from, to }
    from = to
    return slice
  })
}

const point = (angle: number, radius: number) => {
  const at = ((angle - 90) * Math.PI) / 180
  return `${(50 + radius * Math.cos(at)).toFixed(2)} ${(50 + radius * Math.sin(at)).toFixed(2)}`
}

/** O contorno de uma fatia num prato de 100 de lado. A ponta sai do centro para o vão ser igual dos dois lados. */
export function slicePath({ from, to }: Pick<Slice, 'from' | 'to'>, radius: number, gap: number): string {
  const width = to - from
  if (width > 359.9) return `M50 ${50 - radius}A${radius} ${radius} 0 1 1 49.99 ${50 - radius}Z`
  const inset = Math.min(width / 2.2, (Math.asin(gap / radius) * 180) / Math.PI)
  const tip = Math.min(radius * 0.62, gap / Math.sin((width * Math.PI) / 360))
  const large = width - 2 * inset > 180 ? 1 : 0
  return `M${point((from + to) / 2, tip)}L${point(from + inset, radius)}A${radius} ${radius} 0 ${large} 1 ${point(to - inset, radius)}Z`
}

/** Onde escrever o nome dentro da fatia; nulo quando ele não cabe. */
export function labelAt({ from, to, label }: Slice): { x: number; y: number } | null {
  const width = to - from
  const chord = width >= 180 ? 50 : 50 * Math.sin((width * Math.PI) / 360)
  if (width < 38 || label.length * 2.9 > chord * 1.3) return null
  if (width > 359.9) return { x: 50, y: 51.6 }
  const [x = 50, y = 50] = point((from + to) / 2, 25)
    .split(' ')
    .map(Number)
  return { x, y: y + 1.6 }
}

/** Mais calorias, prato maior. Sem conta (ou com as calorias desligadas), todos iguais. */
export const plateScale = (kcal: number | null | undefined) =>
  kcal ? Math.min(1, Math.max(0.66, Math.sqrt(kcal / 720))) : 0.86
