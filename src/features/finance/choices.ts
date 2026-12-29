import { daysBetween } from '@/lib/dates'

import { type Choice } from './match'
import { addMonths, dueIn, invoiceDue, monthOf } from './months'
import { type Account, type Bill, type Entry } from './types'

/** A mesma escolha ("para onde vai") serve ao lançamento e à linha do extrato. */

const around = (day: string) => [0, 1, -1].map((n) => addMonths(monthOf(day), n))
const nearest = (day: string, dues: Array<{ month: string; due: string }>) =>
  [...dues].sort((a, b) => Math.abs(daysBetween(day, a.due)) - Math.abs(daysBetween(day, b.due)))[0]?.month ??
  null

/** O mês da conta que um pagamento neste dia mais provavelmente quita. */
export const billMonth = (bill: Bill, day: string) =>
  nearest(
    day,
    around(day).flatMap((month) => {
      const due = dueIn(bill, month)
      return due ? [{ month, due }] : []
    }),
  )
export const paymentMonth = (card: Account, day: string) =>
  nearest(
    day,
    around(day).map((month) => ({ month, due: invoiceDue(month, card) })),
  ) ?? monthOf(day)

export const choiceValue = (choice: Choice): string =>
  choice.to === 'category' || choice.to === 'bill'
    ? `${choice.to}:${choice.id}`
    : choice.to === 'payment'
      ? `payment:${choice.cardId ?? ''}`
      : choice.to

export function readChoice(
  value: string,
  day: string,
  { bills, cards }: { bills: Bill[]; cards: Account[] },
): Choice {
  const [to, id = ''] = value.split(':')
  if (to === 'category') return { to, id }
  if (to === 'transfer') return { to }
  if (to === 'bill') {
    const bill = bills.find((b) => b.id === id)
    return { to, id, month: (bill && billMonth(bill, day)) ?? monthOf(day) }
  }
  if (to === 'payment') {
    const card = cards.find((c) => c.id === id)
    return { to, cardId: id || null, month: card ? paymentMonth(card, day) : monthOf(day) }
  }
  return { to: 'none' }
}

export const choiceOf = (entry: Entry): Choice =>
  entry.kind === 'transfer'
    ? { to: 'transfer' }
    : entry.kind === 'payment'
      ? { to: 'payment', cardId: entry.pays_card_id, month: entry.month }
      : entry.bill_id
        ? { to: 'bill', id: entry.bill_id, month: entry.month }
        : entry.category_id
          ? { to: 'category', id: entry.category_id }
          : { to: 'none' }
