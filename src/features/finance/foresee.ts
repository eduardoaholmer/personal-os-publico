import { type DayPlan, shareAfter } from './days'
import { type MonthView, split } from './logic'
import { invoiceMonth, monthOf } from './months'
import { type Phrase } from './phrase'
import { type Account } from './types'

/** O que o lançamento escrito vai fazer, antes de a pessoa confirmar. */
export type Foresight = {
  to: 'income' | 'bill' | 'card' | 'month' | 'day' | 'today'
  /** O mês em que conta; no cartão, o da primeira fatura. */
  month: string
  /** No cartão: em quantas vezes e quanto é cada uma. */
  times: number
  each: number
  /** O que resta para hoje e a parte de cada dia seguinte, já com ele. */
  left: number
  next: number
}

export function foresee(
  phrase: Phrase,
  card: Account | undefined,
  view: Pick<MonthView, 'free' | 'month'>,
  plan: DayPlan,
  todayKey: string,
): Foresight | null {
  const { cents, kind, day, installments, monthly } = phrase
  if (!cents) return null
  const onCard = card && !monthly
  const month = monthly?.asked ? view.month : onCard ? invoiceMonth(day, card) : monthOf(day)
  const parts = onCard && kind === 'out' && installments ? split(cents, installments) : [cents]
  const each = parts[1] ?? cents
  const income = kind === 'in' && !onCard
  const to = income
    ? 'income'
    : monthly
      ? 'bill'
      : onCard
        ? 'card'
        : month !== view.month
          ? 'month'
          : day === todayKey
            ? 'today'
            : 'day'

  const first = parts[0] ?? cents
  const change = month !== view.month ? 0 : kind === 'in' ? first : -first
  const free = view.free + change
  const spentToday = plan.share - plan.left + (to === 'today' ? cents : 0)
  const left = Math.max(0, (free + spentToday) / (plan.days - plan.today + 1)) - spentToday
  return {
    to,
    month,
    times: parts.length,
    each,
    left,
    next: left < 0 ? shareAfter(free, plan.days, plan.today) : left + spentToday,
  }
}
