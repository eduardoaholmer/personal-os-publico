import { type MonthView } from '../logic'

/** Para onde o dinheiro foi. Cada um tem a sua cor, e o nome fica sempre escrito ao lado. */
export type Cash = 'bill' | 'day' | 'card' | 'free' | 'now'
export const CASH: Record<Cash, string> = {
  bill: 'cash-bill',
  day: 'cash-day',
  card: 'cash-card',
  free: 'cash-free',
  now: 'cash-now',
}

/** As quatro partes do que entrou, na ordem em que saem. */
const PARTS = [
  { key: 'fixed', cash: 'bill', name: 'Contas' },
  { key: 'daily', cash: 'day', name: 'Dia a dia' },
  { key: 'card', cash: 'card', name: 'Cartão' },
  { key: 'free', cash: 'free', name: 'Livre' },
] as const

/** O que está aceso: uma parte do mês ou uma categoria. O resto apaga um pouco. */
export type Lit = Cash | { category: string | null } | null

/** Contas, dia a dia, cartão e livre: o que tem valor, com o tamanho de cada um. */
export const partsOf = (view: Pick<MonthView, 'income' | 'fixed' | 'daily' | 'card' | 'free'>) => {
  const whole = Math.max(view.income, view.fixed + view.daily + view.card, 1)
  return PARTS.filter(({ key }) => view[key] > 0).map((part) => ({
    ...part,
    cents: view[part.key],
    size: view[part.key] / whole,
  }))
}

/** Quanto vale cada ranhura nos tubos e nas faturas: só textura, sem número escrito. */
export const GROOVE = 5000
