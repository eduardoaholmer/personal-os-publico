import { type Account, type Bill } from './types'

/** Contas com mês. Um mês é o seu dia 1 ("2026-12-01"), como no banco. */

const pad = (n: number) => String(n).padStart(2, '0')
const indexOf = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1
const fromIndex = (index: number) => `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`

export const monthOf = (day: string) => `${day.slice(0, 7)}-01`
export const dayNumber = (day: string) => Number(day.slice(8, 10))
export const addMonths = (month: string, n: number) => fromIndex(indexOf(month) + n)
export const monthsBetween = (from: string, to: string) => indexOf(to) - indexOf(from)
export const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
/** O dia pedido neste mês, ou o último quando o mês é menor. */
export const dayIn = (month: string, day: number) =>
  `${month.slice(0, 8)}${pad(Math.min(day, daysIn(month)))}`

const NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
export const monthName = (month: string) => NAMES[Number(month.slice(5, 7)) - 1] ?? ''
/** "dezembro" no ano corrente, "dezembro de 2025" fora dele. */
export const monthLabel = (month: string, today: string) =>
  month.slice(0, 4) === today.slice(0, 4) ? monthName(month) : `${monthName(month)} de ${month.slice(0, 4)}`
/** "Dez" no ano corrente, "Jan 27" fora dele. */
export function monthShort(month: string, today: string) {
  const name = monthName(month).slice(0, 3)
  const label = name.charAt(0).toUpperCase() + name.slice(1)
  return month.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${month.slice(2, 4)}`
}

export type CardDays = Pick<Account, 'closing_day' | 'due_day'>

/** A fatura fecha no mesmo mês em que vence, ou no anterior? */
const closesBefore = (card: CardDays) => ((card.due_day ?? 1) > (card.closing_day ?? 1) ? 0 : 1)

/** O mês em que uma compra conta: o do vencimento da fatura. No dia do fechamento já é a próxima. */
export function invoiceMonth(day: string, card: CardDays): string {
  const month = monthOf(day)
  const closing = Math.min(card.closing_day ?? 1, daysIn(month))
  return addMonths(month, (dayNumber(day) < closing ? 0 : 1) + closesBefore(card))
}
export const invoiceCloses = (month: string, card: CardDays) =>
  dayIn(addMonths(month, -closesBefore(card)), card.closing_day ?? 1)
export const invoiceDue = (month: string, card: CardDays) => dayIn(month, card.due_day ?? 1)

/** O vencimento desta conta neste mês, se houver. Sempre contado a partir do primeiro. */
export function dueIn(bill: Pick<Bill, 'starts_on' | 'every_months' | 'ends_on'>, month: string) {
  const passed = monthsBetween(monthOf(bill.starts_on), month)
  if (passed < 0 || (bill.every_months === 0 ? passed !== 0 : passed % bill.every_months !== 0)) return null
  const due = dayIn(month, dayNumber(bill.starts_on))
  return bill.ends_on && due > bill.ends_on ? null : due
}
