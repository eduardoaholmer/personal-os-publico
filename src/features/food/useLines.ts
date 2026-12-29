import { useMemo, useState } from 'react'

import { gramsOf, readFoods, toIngredient } from './phrase'
import { type Book, type Food, type Ingredient } from './types'

export type Line = Ingredient & { id: string }

/**
 * Os alimentos de um prato ou do que se comeu: o que já está na lista e, embaixo, o que o texto
 * em edição diz. Mexer numa linha do texto passa todas para a lista.
 */
export function useLines(start: Ingredient[], book: Book, startText = '') {
  const [saved, setSaved] = useState<Line[]>(() => start.map((i) => ({ ...i, id: crypto.randomUUID() })))
  const [text, setText] = useState(startText)
  const typed = useMemo(
    () => readFoods(text, book).map((r, i): Line => ({ ...toIngredient(r), id: `texto-${i}` })),
    [text, book],
  )
  const lines = [...saved, ...typed]

  function commit(next: (line: Line) => Line | null) {
    setSaved(
      lines
        .map(next)
        .filter((line) => line !== null)
        .map((line) => (line.id.startsWith('texto-') ? { ...line, id: crypto.randomUUID() } : line)),
    )
    setText('')
  }
  return {
    lines,
    text,
    setText,
    /** O texto vira linhas e o campo fica livre para o próximo. */
    absorb: () => commit((line) => line),
    update: (id: string, patch: Partial<Ingredient>) =>
      commit((line) => (line.id === id ? { ...line, ...patch } : line)),
    remove: (id: string) => commit((line) => (line.id === id ? null : line)),
    items: () => lines.map(toIngredient),
  }
}
export type Lines = ReturnType<typeof useLines>

/** Troca o alimento e refaz o peso; uma medida que o novo não tem vira gramas. */
export function withFood(line: Ingredient, food: Food): Partial<Ingredient> {
  const { qty, unit, grams } = line
  const known = unit === 'g' || unit === 'ml' || food.units.some(([name]) => name === unit)
  if (qty && known) return { name: food.name, food: food.id, grams: gramsOf(food, qty, unit) }
  if (grams) return { name: food.name, food: food.id, qty: grams, unit: 'g', grams }
  const first = food.units[0]?.[0]
  if (qty && first) return { name: food.name, food: food.id, unit: first, grams: gramsOf(food, qty, first) }
  return { name: food.name, food: food.id, qty: null, unit: null, grams: null }
}

const heavy = (unit: string | null) => unit === 'g' || unit === 'ml'

/** O passo do − e do +: de 10 em 10 g, de 50 em 50 a partir de 100; medidas, de uma em uma. */
export function stepped(qty: number | null, unit: string | null, up: boolean): number {
  const now = qty ?? 0
  if (heavy(unit)) {
    const step = up ? (now >= 100 ? 50 : 10) : now > 100 ? 50 : 10
    const next = up ? Math.floor(now / step) * step + step : Math.ceil(now / step) * step - step
    return Math.max(10, next)
  }
  if (up) return now < 0.5 ? 1 : now < 1 ? 1 : now + 1
  return now <= 1 ? 0.5 : now - 1
}

/** As medidas de um alimento, com o grama sempre por último. */
export function unitsFor(food: Food | undefined, current: string | null): string[] {
  const units = (food?.units ?? []).map(([name]) => name)
  if (current && !units.includes(current) && current !== 'g') units.unshift(current)
  return [...new Set([...units, 'g'])]
}
