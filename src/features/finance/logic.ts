import {
  addMonths,
  dayNumber,
  daysIn,
  dueIn,
  invoiceCloses,
  invoiceDue,
  invoiceMonth,
  monthOf,
} from './months'
import { type Account, type Bill, type Category, type Entry, type FinanceData } from './types'

/**
 * Os números do mês. Uma regra só, para tudo fechar:
 *   entrou = contas fixas + dia a dia + cartão + livre
 * - conta fixa: o valor pago; se ainda não foi paga, o esperado;
 * - dia a dia: gasto fora do cartão que não é conta fixa;
 * - cartão: as compras da fatura que vence no mês. O pagamento dela não soma de novo; se as
 *   compras não estão aqui, o pagamento é a única notícia do gasto, e aí ele conta.
 */

const sum = (list: Array<{ amount_cents: number }>) => list.reduce((total, e) => total + e.amount_cents, 0)
export const alive = <T extends { deleted_at: string | null }>(list: T[]) => list.filter((x) => !x.deleted_at)

/** Uma coisa a pagar (conta ou fatura) ou a receber neste mês. */
export type Due = {
  id: string
  kind: 'bill' | 'invoice' | 'income'
  name: string
  cents: number
  day: string
  bill?: Bill
  card?: Account
  /** O que marca como paga (ou recebida). Vazio = em aberto. */
  paidBy: Entry[]
}

export type CategorySpend = {
  category: Category | null
  spent: number
  /** O gasto se divide em dia a dia e cartão; estorno desconta do cartão. */
  daily: number
  card: number
  /** Quanto deve dar até o fim do mês, no ritmo atual. Igual ao gasto quando não dá para prever. */
  forecast: number
  status: 'over' | 'near' | 'ok' | 'none'
}

export type MonthView = {
  month: string
  phase: 'past' | 'now' | 'future'
  received: number
  expected: number
  income: number
  fixed: number
  daily: number
  card: number
  free: number
  /** Contas e faturas, na ordem do vencimento. */
  dues: Due[]
  incomes: Due[]
  toPay: number
  categories: CategorySpend[]
  spent: number
  /** Gasto por dia no dia a dia. Nulo enquanto há pouco para dizer. */
  pace: number | null
  /** Como o mês fecha: o livre, menos o ritmo dos dias que faltam. */
  closes: number
  entries: Entry[]
  /** Os gastos do dia a dia: os que saem da parte de cada dia. */
  dailyEntries: Entry[]
  /** Os lançamentos que somam nas categorias: dia a dia e compras do cartão. */
  counted: Entry[]
}

/** Previsão pede uma semana e alguns lançamentos: uma compra grande no dia 2 não é ritmo. */
const PACE_DAYS = 7
const PACE_ENTRIES = 3

export function monthView(data: FinanceData, month: string, today: string): MonthView {
  const current = monthOf(today)
  const phase = month < current ? 'past' : month > current ? 'future' : 'now'
  const cards = new Map(data.accounts.filter((a) => a.kind === 'card').map((a) => [a.id, a]))
  const entries = alive(data.entries).filter((e) => e.month === month)
  const onCard = (e: Entry) => e.account_id !== null && cards.has(e.account_id)

  const direct = entries.filter((e) => !onCard(e))
  const incomeEntries = direct.filter((e) => e.kind === 'in')
  const spending = direct.filter((e) => e.kind === 'out')
  const dailyEntries = spending.filter((e) => !e.bill_id)

  const dues: Due[] = []
  const incomes: Due[] = []
  let fixed = 0
  let expected = 0
  const settled = new Set<string>()
  for (const bill of data.bills) {
    const day = dueIn(bill, month)
    const paidBy = entries.filter((e) => e.bill_id === bill.id)
    // Conta apagada some do que falta pagar, mas o que ela já custou continua no mês.
    if (!day || (bill.deleted_at && !paidBy.length)) continue
    settled.add(bill.id)
    const paid = sum(paidBy)
    const item = {
      id: bill.id,
      name: bill.name,
      day,
      bill,
      paidBy,
      cents: paidBy.length ? paid : bill.amount_cents,
    }
    if (bill.kind === 'in') {
      incomes.push({ ...item, kind: 'income' })
      if (!paidBy.length) expected += bill.amount_cents
    } else {
      dues.push({ ...item, kind: 'bill' })
      // Conta paga no cartão já está na fatura.
      fixed += paidBy.length ? sum(paidBy.filter((e) => !onCard(e))) : bill.amount_cents
    }
  }
  // Pagamento de uma conta que não vence neste mês (o vencimento mudou depois, por exemplo).
  fixed += sum(spending.filter((e) => e.bill_id && !settled.has(e.bill_id)))

  let card = 0
  const payments = entries.filter((e) => e.kind === 'payment')
  for (const account of cards.values()) {
    const bought = invoiceTotal(data, account.id, month)
    const paidBy = payments.filter((e) => e.pays_card_id === account.id)
    const cents = bought || sum(paidBy)
    if (!cents) continue
    card += cents
    dues.push({
      id: account.id,
      kind: 'invoice',
      name: invoiceName(account, cards.size),
      cents,
      day: invoiceDue(month, account),
      card: account,
      paidBy,
    })
  }
  if (!card) card = sum(payments.filter((e) => !e.pays_card_id))

  const byDay = (a: Due, b: Due) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'pt-BR')
  dues.sort(byDay)
  incomes.sort(byDay)

  const received = sum(incomeEntries)
  const income = received + expected
  const daily = sum(dailyEntries)
  const free = income - fixed - daily - card

  const days = daysIn(month)
  const passed = phase === 'now' ? dayNumber(today) : days
  const paced = phase === 'now' && passed >= PACE_DAYS && dailyEntries.length >= PACE_ENTRIES
  const pace = paced ? daily / passed : null
  const closes = Math.round(free - (pace ?? 0) * (days - passed))

  const newest = (a: Entry, b: Entry) =>
    b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at)
  const counted = [...dailyEntries, ...entries.filter(onCard)].sort(newest)
  const categories = spendByCategory(data, counted, onCard, phase, passed, days)
  return {
    month,
    phase,
    received,
    expected,
    income,
    fixed,
    daily,
    card,
    free,
    dues,
    incomes,
    toPay: dues.reduce((total, d) => (d.paidBy.length ? total : total + d.cents), 0),
    categories,
    spent: categories.reduce((total, c) => total + c.spent, 0),
    pace,
    closes,
    entries: [...entries].sort(newest),
    dailyEntries: [...dailyEntries].sort(newest),
    counted,
  }
}

const invoiceName = (card: Account, count: number) => (count > 1 ? `Fatura ${card.name}` : 'Fatura do cartão')

/** Compras menos estornos da fatura que vence neste mês. */
export function invoiceTotal(data: FinanceData, cardId: string, month: string): number {
  let total = 0
  for (const e of data.entries) {
    if (e.deleted_at || e.account_id !== cardId || e.month !== month) continue
    if (e.kind === 'out') total += e.amount_cents
    else if (e.kind === 'in') total -= e.amount_cents
  }
  return Math.max(0, total)
}

function spendByCategory(
  data: FinanceData,
  entries: Entry[],
  onCard: (e: Entry) => boolean,
  phase: MonthView['phase'],
  passed: number,
  days: number,
): CategorySpend[] {
  const groups = new Map<string | null, { spent: number; daily: number; count: number }>()
  for (const e of entries) {
    if (e.kind !== 'out' && e.kind !== 'in') continue
    const group = groups.get(e.category_id) ?? { spent: 0, daily: 0, count: 0 }
    group.spent += e.kind === 'out' ? e.amount_cents : -e.amount_cents
    if (!onCard(e)) {
      group.daily += e.amount_cents
      group.count += 1
    }
    groups.set(e.category_id, group)
  }
  const list = data.categories
    .filter((c) => !c.deleted_at || groups.has(c.id))
    .map((category): CategorySpend => {
      const { spent, daily, count } = groups.get(category.id) ?? { spent: 0, daily: 0, count: 0 }
      const paced = phase === 'now' && passed >= PACE_DAYS && count >= PACE_ENTRIES
      const forecast = Math.round(spent + (paced ? (daily / passed) * (days - passed) : 0))
      const limit = category.limit_cents
      const status = !limit ? 'none' : spent > limit ? 'over' : forecast > limit ? 'near' : 'ok'
      return { category, spent, daily, card: spent - daily, forecast, status }
    })
  const loose = groups.get(null)
  if (loose?.spent) {
    const { spent, daily } = loose
    list.push({ category: null, spent, daily, card: spent - daily, forecast: spent, status: 'none' })
  }
  // Sempre na mesma ordem: um tubo não troca de lugar porque a pessoa lançou algo.
  return list.sort((a, b) => (a.category?.position ?? 1e9) - (b.category?.position ?? 1e9))
}

export type Invoice = {
  month: string
  cents: number
  due: string
  closes: string
  paid: boolean
  /** closed = esperando pagamento; open = recebendo compras; later = só parcelas já compradas. */
  status: 'paid' | 'closed' | 'open' | 'later'
}

export function invoice(data: FinanceData, card: Account, month: string, today: string): Invoice {
  const paid = data.entries.some((e) => !e.deleted_at && e.pays_card_id === card.id && e.month === month)
  const closes = invoiceCloses(month, card)
  const open = invoiceMonth(today, card)
  return {
    month,
    cents: invoiceTotal(data, card.id, month),
    due: invoiceDue(month, card),
    closes,
    paid,
    status: paid ? 'paid' : month < open ? 'closed' : month === open ? 'open' : 'later',
  }
}

/** Limite menos tudo o que já foi comprado e ainda não foi pago, da fatura deste mês em diante. */
export function freeLimit(data: FinanceData, card: Account, today: string): number | null {
  if (!card.limit_cents) return null
  const current = monthOf(today)
  const months = new Set(
    alive(data.entries)
      .filter((e) => e.account_id === card.id && e.month >= current)
      .map((e) => e.month),
  )
  let used = 0
  for (const month of months) {
    const { paid, cents } = invoice(data, card, month, today)
    if (!paid) used += cents
  }
  return card.limit_cents - used
}

/** As contas do mês passado que ninguém marcou: não somam no mês, mas pedem uma resposta. */
export const forgotten = (view: MonthView) => view.dues.filter((d) => d.kind === 'bill' && !d.paidBy.length)

/** Parcelas iguais; os centavos que sobram vão na primeira, como o banco faz. */
export function split(cents: number, times: number): number[] {
  const each = Math.floor(cents / times)
  return Array.from({ length: times }, (_, i) => (i ? each : cents - each * (times - 1)))
}

export const nextMonths = (month: string, n: number) =>
  Array.from({ length: n }, (_, i) => addMonths(month, i))
