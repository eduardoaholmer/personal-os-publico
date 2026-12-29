import { daysBetween, weekdayName } from '@/lib/dates'

import { type MoneyFormat } from '../hooks'
import { type CategorySpend, type Due, type Invoice } from '../logic'
import { plain, toCents } from '../money'
import { dayNumber, monthName, monthOf } from '../months'
import { type Entry, type FinanceData } from '../types'

/** Os textos curtos das telas de Finanças. */

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "a, b e c". */
export const listText = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "hoje", "ontem", "amanhã" ou "quinta, 14". Fora do mês à vista, diz o mês. */
export function dayText(day: string, today: string, month = monthOf(today)) {
  const left = daysBetween(today, day)
  if (left === 0) return 'hoje'
  if (left === -1) return 'ontem'
  if (left === 1) return 'amanhã'
  const other = monthOf(day) === month ? '' : ` de ${monthName(day)}`
  return `${weekdayName(day).toLowerCase()}, ${dayNumber(day)}${other}`
}

export type DueState = 'paid' | 'late' | 'today' | 'open'
export const dueState = (due: Due, today: string): DueState =>
  due.paidBy.length ? 'paid' : due.day < today ? 'late' : due.day === today ? 'today' : 'open'

/** "vence amanhã", "vence dia 26", "venceu ontem", "paga no dia 10". */
export function whenText(due: Due, today: string): string {
  const [paid] = due.paidBy
  const income = due.kind === 'income'
  if (paid) return `${income ? 'recebido' : 'paga'} no dia ${dayNumber(paid.day)}`
  const left = daysBetween(today, due.day)
  const day =
    left === 0 ? 'hoje' : left === 1 ? 'amanhã' : left === -1 ? 'ontem' : `dia ${dayNumber(due.day)}`
  if (left < 0) return `${income ? 'era para entrar' : 'venceu'} ${day}`
  return `${income ? 'entra' : 'vence'} ${day}`
}

export function limitText(item: CategorySpend, money: MoneyFormat): string {
  const limit = item.category?.limit_cents
  if (!item.category) return 'escolha a categoria nos lançamentos'
  if (!limit) return 'sem limite'
  if (item.status === 'over') return `! Passou ${money.round(item.spent - limit)}`
  if (item.status === 'near') return `! Deve passar ${money.round(item.forecast - limit)}`
  return `Restam ${money.round(limit - item.spent)}`
}

/** De onde saiu ou para onde vai: a cor da moeda ao lado do lançamento. */
export type EntryCash = 'bill' | 'day' | 'card' | 'free' | 'none'

/** "Mercado, cartão, 2 de 3". Com `times`, a compra inteira: "Mercado, cartão em 3x". */
export function entryInfo(
  entry: Entry,
  data: FinanceData,
  times?: number,
): { text: string; cash: EntryCash } {
  const category = data.categories.find((c) => c.id === entry.category_id)
  const account = data.accounts.find((a) => a.id === entry.account_id)
  const bill = data.bills.find((b) => b.id === entry.bill_id)
  const what =
    entry.kind === 'payment'
      ? 'Pagamento de fatura'
      : entry.kind === 'transfer'
        ? 'Entre contas, não conta'
        : bill
          ? entry.kind === 'in'
            ? 'Entrada esperada'
            : 'Conta fixa'
          : category
            ? category.name
            : entry.kind === 'in'
              ? account?.kind === 'card'
                ? 'Estorno'
                : 'Entrada'
              : 'Sem categoria'
  const card = account?.kind === 'card'
  const parts = [
    what,
    card ? (times ? `cartão em ${times}x` : 'cartão') : null,
    entry.installment && !times ? `${entry.installment} de ${entry.installments}` : null,
  ]
  const quiet = entry.kind === 'payment' || entry.kind === 'transfer'
  return {
    text: parts.filter(Boolean).join(', '),
    cash: quiet ? 'none' : card ? 'card' : entry.kind === 'in' ? 'free' : bill ? 'bill' : 'day',
  }
}

export const MONEY_ERROR = 'Escreva um valor maior que zero, como 82,40.'
/** Texto do campo a partir dos centavos. */
export const moneyText = (cents: number | null) => (cents === null ? '' : plain(cents))
/** Centavos digitados, ou nulo quando não é um valor maior que zero. */
export function readMoney(text: string) {
  const cents = Math.abs(toCents(text) ?? 0)
  return cents > 0 && cents <= 100_000_000_000 ? cents : null
}

/** "26/12" */
export const brDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

/** "✓ paga", "vence 18", "! venceu 18", "aberta" ou "parcelas". */
export function invoiceText(item: Invoice, today: string) {
  if (!item.cents) return ''
  if (item.status === 'paid') return '✓ paga'
  if (item.status === 'open') return 'aberta'
  if (item.status === 'later') return 'parcelas'
  return item.due < today ? `! venceu ${dayNumber(item.due)}` : `vence ${dayNumber(item.due)}`
}
