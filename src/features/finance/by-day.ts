import { alive } from './logic'
import { monthOf } from './months'
import { type Entry, type FinanceData } from './types'

/** Um lançamento, ou a compra parcelada inteira. */
type Item = { entry: Entry; times?: number }

/** O que foi lançado no mês, pelo dia em que aconteceu. A compra parcelada é uma só, com o valor inteiro. */
export function entriesByDay(data: FinanceData, month: string): Array<{ day: string; items: Item[] }> {
  const groups = new Map<string, Entry[]>()
  for (const e of alive(data.entries)) {
    if (monthOf(e.day) !== month) continue
    const key = e.group_id ?? e.id
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const items = [...groups.values()].map((parts): Item => {
    const [first] = [...parts].sort((a, b) => (a.installment ?? 0) - (b.installment ?? 0)) as [Entry]
    if (parts.length < 2) return { entry: first }
    const amount_cents = parts.reduce((total, e) => total + e.amount_cents, 0)
    return { entry: { ...first, amount_cents }, times: first.installments ?? parts.length }
  })
  const days = [...new Set(items.map((i) => i.entry.day))].sort().reverse()
  return days.map((day) => ({
    day,
    items: items
      .filter((i) => i.entry.day === day)
      .sort((a, b) => b.entry.created_at.localeCompare(a.entry.created_at)),
  }))
}
