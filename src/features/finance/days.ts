import { type MonthView } from './logic'
import { dayIn, dayNumber, daysIn } from './months'
import { type Entry } from './types'

/**
 * O mês dia a dia. O que está livre se reparte pelos dias que faltam, contando hoje: gastou menos, as
 * próximas partes crescem; gastou mais, encolhem. Conta fixa e fatura já saíram antes de repartir.
 */
export type DayPlan = {
  days: number
  /** Hoje, de 1 a 31. Zero quando o mês não é o atual. */
  today: number
  /** O dia a dia de cada dia, do primeiro ao último lançado. */
  spent: Entry[][]
  totals: number[]
  /** Quanto dava para gastar em cada dia, com o que se sabia nele. */
  could: number[]
  /** A parte de um dia: a de hoje, já contando o que saiu hoje; no mês que vem, a de qualquer um. */
  share: number
  /** O que ainda dá para gastar hoje. Negativo quando passou. */
  left: number
  /** A parte de cada dia depois de hoje. */
  next: number
  /** O dia em que o livre acaba, no ritmo de agora. Nulo quando chega ao fim do mês. */
  runsOut: number | null
}

const sum = (list: Entry[]) => list.reduce((total, e) => total + e.amount_cents, 0)

export function dayPlan(view: MonthView, todayKey: string): DayPlan {
  const { month, phase, free, dailyEntries } = view
  const days = daysIn(month)
  const today = phase === 'now' ? dayNumber(todayKey) : 0
  // Gasto de outro mês que conta neste fica na ponta mais próxima.
  const within = (day: string) => (day < month ? 1 : day > dayIn(month, 31) ? days : dayNumber(day))
  const spent = Array.from({ length: days }, (): Entry[] => [])
  for (const entry of [...dailyEntries].reverse()) spent[within(entry.day) - 1]?.push(entry)
  const totals = spent.map(sum)

  // O que já está marcado para depois de hoje sai antes de repartir.
  const past = phase === 'now' ? today : phase === 'past' ? days : 0
  let rest = free + totals.slice(0, past).reduce((a, b) => a + b, 0)
  const could = totals.map((total, i) => {
    const each = Math.max(0, rest / (days - i))
    if (i < past) rest -= total
    return each
  })

  const spentToday = totals[today - 1] ?? 0
  const share =
    phase === 'now'
      ? Math.max(0, (free + spentToday) / (days - today + 1))
      : phase === 'future'
        ? Math.max(0, free / days)
        : 0
  const left = share - spentToday
  return {
    days,
    today,
    spent,
    totals,
    could,
    share,
    left,
    next: left < 0 ? shareAfter(free, days, today) : share,
    runsOut:
      view.pace && view.closes < 0 && free > 0 ? Math.min(days, today + Math.floor(free / view.pace)) : null,
  }
}

/** O livre repartido pelos dias depois de hoje. */
export const shareAfter = (free: number, days: number, today: number) =>
  today < days ? Math.max(0, free / (days - today)) : 0

/** Quanto pode valer uma moeda, em centavos. */
const WORTH = [500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000]

/**
 * Quanto vale cada moeda e a altura dela, para a parte do dia caber na área. Dois dias pesados podem passar
 * do topo: a escala é a do mês comum, e o valor deles fica escrito.
 */
export function coinScale(plan: Pick<DayPlan, 'totals' | 'share' | 'today'>, height: number, pitch: number) {
  const { totals, share, today } = plan
  const third = [...totals].sort((a, b) => b - a)[2] ?? 0
  const most = Math.max(share, third, totals[today - 1] ?? 0, 1)
  const worth = WORTH.find((w) => (most / w) * pitch <= height * 0.92) ?? (WORTH.at(-1) as number)
  // Poucas moedas ficam um pouco mais altas, para a pilha não parecer vazia.
  return { worth, pitch: Math.min(pitch * 1.34, Math.max(pitch, (height * 0.74) / (most / worth))) }
}

/** Moedas inteiras e o pedaço da última, de 0 a 1. */
export function coinsIn(cents: number, worth: number) {
  const many = Math.max(0, cents) / worth
  const full = Math.floor(many + 1e-6)
  return { full, rest: Math.max(0, many - full) }
}
