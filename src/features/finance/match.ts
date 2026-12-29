import { daysBetween } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { alive, invoiceTotal, type MonthView, monthView } from './logic'
import { guessCategory, merchantKey } from './merchants'
import { addMonths, invoiceMonth, monthOf } from './months'
import { type StatementLine } from './statement'
import { type Account, type Entry, type EntryKind, type FinanceData } from './types'

/** Compara o extrato com o que já existe: o que é novo, o que já está aqui e o que não conta. */

/** O que a linha vai virar. Uma escolha só, para caber num campo. */
export type Choice =
  | { to: 'category'; id: string }
  | { to: 'bill'; id: string; month: string }
  | { to: 'none' }
  | { to: 'payment'; cardId: string | null; month: string }
  | { to: 'transfer' }

export type ImportRow = {
  id: string
  line: StatementLine
  key: string
  /** here: já está aqui; payment: pagamento de fatura; new: novo. */
  state: 'new' | 'here' | 'payment'
  /** O lançamento que já existe, quando a linha é a mesma compra digitada antes. */
  match: Entry | null
  choice: Choice
  from: 'learned' | 'guess' | 'bill' | null
  include: boolean
}

export type Target = {
  /** Nulo = conta nova: nada para comparar por chave. */
  account: Pick<Account, 'id'> | null
  kind: 'bank' | 'card'
  /** Fatura escolhida (só cartão). */
  month: string
}

/** As chaves do que veio do banco começam assim: nunca se confundem com as de um arquivo. */
const LIVE = 'banco|'
const isLive = (key: string | null) => key?.startsWith(LIVE) ?? false

/**
 * Do banco, o id que ele dá. De um arquivo, dia, valor, texto e a vez em que aparece: igual em toda
 * exportação do mesmo período.
 */
export function lineKeys(lines: StatementLine[]): string[] {
  const seen = new Map<string, number>()
  return lines.map((l) => {
    if (l.ref) return `${LIVE}${l.ref}`.slice(0, 300)
    const part = l.installment ? ` ${l.installment}/${l.installments}` : ''
    const base = `${l.ref === null ? LIVE : ''}${l.day}|${l.cents}|${normalize(l.description).slice(0, 200)}${part}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return `${base}|${n}`
  })
}

const PAYS_INVOICE =
  /\bfatura\b|\b(?:pagamento|pagto|pgto|pag)\b.*\b(?:cartao|cartoes|card)\b|\bcartao de credito\b.*\bpagamento\b/
const CARD_CREDIT = /\b(?:pagamento|pagto|pgto|pag)\b/

export function planImport(
  lines: StatementLine[],
  target: Target,
  data: FinanceData,
  today: string,
): ImportRow[] {
  const keys = lineKeys(lines)
  const entries = alive(data.entries)
  const cards = data.accounts.filter((a) => a.kind === 'card')
  const isCard = (id: string | null) => cards.some((c) => c.id === id)
  const known = new Set(
    target.account ? entries.filter((e) => e.account_id === target.account?.id).map((e) => e.import_key) : [],
  )
  const keySet = new Set(keys)
  const history = [...entries].sort((a, b) => b.day.localeCompare(a.day))
  const used = new Set<string>()
  const settledBills = new Set<string>()
  const views = new Map<string, MonthView>()
  const viewOf = (month: string) => {
    const view = views.get(month) ?? monthView(data, month, today)
    views.set(month, view)
    return view
  }

  return lines
    .map((line, i): ImportRow => {
      const key = keys[i] ?? ''
      const row = { id: String(i), line, key, match: null, from: null }
      const spent = line.cents < 0
      const amount = Math.abs(line.cents)
      const plain = normalize(line.description)
      const pays = target.kind === 'bank' && spent && PAYS_INVOICE.test(plain)

      const suggestion = suggest()
      if (known.has(key)) return { ...row, state: 'here', include: false, ...suggestion }

      const typed = entries.find((e) => {
        if (used.has(e.id) || (e.account_id && e.account_id !== target.account?.id)) return false
        if (e.import_key && !sameElsewhere(e, line, key)) return false
        if (pays !== (e.kind === 'payment') || e.kind === 'transfer') return false
        if (!pays && (e.kind === 'out') !== spent) return false
        // Parcela arredonda centavos diferentes em cada banco.
        if (Math.abs(e.amount_cents - amount) > (e.installments ? 2 : 0)) return false
        if (target.kind === 'card')
          return (
            e.account_id !== null &&
            e.month === target.month &&
            e.installment === line.installment &&
            (line.installment ? true : Math.abs(daysBetween(e.day, line.day)) <= 3)
          )
        return !isCard(e.account_id) && Math.abs(daysBetween(e.day, line.day)) <= (e.bill_id || pays ? 7 : 3)
      })
      if (typed) {
        used.add(typed.id)
        return { ...row, state: 'here', include: false, match: typed, ...suggestion }
      }
      if (pays) return { ...row, state: 'payment', include: true, ...suggestion }
      // Na fatura, o pagamento da anterior aparece como crédito: não é compra nem estorno.
      if (target.kind === 'card' && !spent && CARD_CREDIT.test(plain))
        return { ...row, state: 'payment', include: false, ...suggestion }
      return { ...row, state: 'new', include: true, ...suggestion }

      /**
       * A mesma linha com outra chave: já veio pelo outro caminho (arquivo ou banco), ou o banco trocou
       * o id dela quando a fatura fechou. O dia tem de ser o mesmo, senão a passagem de ontem engole a
       * de hoje; só a parcela, que cada banco data de um jeito, vale pelo número.
       */
      function sameElsewhere(e: Entry, line: StatementLine, key: string): boolean {
        if (keySet.has(e.import_key ?? '')) return false
        if (line.installment ? e.installments !== line.installments : e.day !== line.day) return false
        if (isLive(e.import_key) !== isLive(key)) return true
        return isLive(key) && normalize(e.description) === normalize(line.description)
      }

      function suggest(): Pick<ImportRow, 'choice' | 'from'> {
        if (pays) {
          const months = [0, 1, -1].map((n) => addMonths(monthOf(line.day), n))
          for (const month of months)
            for (const card of cards)
              if (invoiceTotal(data, card.id, month) === amount)
                return { choice: { to: 'payment', cardId: card.id, month }, from: null }
          const active = alive(cards)
          const cardId = active.length === 1 ? (active[0]?.id ?? null) : null
          return { choice: { to: 'payment', cardId, month: monthOf(line.day) }, from: null }
        }
        const merchant = merchantKey(line.description)
        const before = merchant
          ? history.find(
              (e) =>
                (e.category_id || e.bill_id || e.kind === 'transfer') &&
                (e.kind === 'transfer' || (e.kind === 'out') === spent) &&
                merchantKey(e.description) === merchant,
            )
          : undefined
        if (target.kind === 'bank') {
          const bill = openBill(before?.bill_id ?? null)
          if (bill) return { choice: bill, from: before?.bill_id ? 'learned' : 'bill' }
          if (before?.kind === 'transfer') return { choice: { to: 'transfer' }, from: 'learned' }
        }
        if (!spent && target.kind === 'bank') return { choice: { to: 'none' }, from: null }
        const alivecats = alive(data.categories)
        if (before?.category_id && alivecats.some((c) => c.id === before.category_id))
          return { choice: { to: 'category', id: before.category_id }, from: 'learned' }
        const guess = guessCategory(line.description, alivecats)
        return guess
          ? { choice: { to: 'category', id: guess.id }, from: 'guess' }
          : { choice: { to: 'none' }, from: null }
      }

      /** Conta do mês em aberto com este valor, ou a que este lugar sempre paga. */
      function openBill(learned: string | null): Choice | null {
        for (const month of [
          monthOf(line.day),
          addMonths(monthOf(line.day), 1),
          addMonths(monthOf(line.day), -1),
        ]) {
          const view = viewOf(month)
          const due = (spent ? view.dues : view.incomes).find(
            (d) =>
              d.bill &&
              !d.bill.deleted_at &&
              !d.paidBy.length &&
              !settledBills.has(`${d.id}|${month}`) &&
              Math.abs(daysBetween(d.day, line.day)) <= 10 &&
              (d.id === learned || d.cents === amount),
          )
          if (due) {
            settledBills.add(`${due.id}|${month}`)
            return { to: 'bill', id: due.id, month }
          }
        }
        return null
      }
    })
    .sort((a, b) => b.line.day.localeCompare(a.line.day))
}

/** A fatura do arquivo: a que recebe a maioria das compras à vista. */
export function guessInvoice(
  lines: StatementLine[],
  card: Pick<Account, 'closing_day' | 'due_day'>,
): string | null {
  const votes = new Map<string, number>()
  const whole = lines.filter((l) => l.cents < 0 && !(l.installment && l.installment > 1))
  for (const line of whole.length ? whole : lines) {
    const month = invoiceMonth(line.day, card)
    votes.set(month, (votes.get(month) ?? 0) + 1)
  }
  return [...votes].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null
}

/** O que muda numa linha quando a pessoa escolhe para onde ela vai. O mesmo lugar acompanha. */
export function choose(rows: ImportRow[], id: string, choice: Choice): ImportRow[] {
  const picked = rows.find((r) => r.id === id)
  if (!picked) return rows
  const merchant = merchantKey(picked.line.description)
  const spreads = choice.to === 'category' || choice.to === 'transfer'
  return rows.map((row) => {
    if (row.id === id) return { ...row, choice, from: null, include: true }
    const same =
      spreads &&
      merchant !== '' &&
      row.state === 'new' &&
      row.from !== 'learned' &&
      (row.choice.to === 'none' || row.from === 'guess') &&
      row.line.cents < 0 === picked.line.cents < 0 &&
      merchantKey(row.line.description) === merchant
    return same ? { ...row, choice, from: null } : row
  })
}

export type ImportedEntry = Pick<
  Entry,
  | 'kind'
  | 'amount_cents'
  | 'description'
  | 'day'
  | 'month'
  | 'account_id'
  | 'category_id'
  | 'bill_id'
  | 'pays_card_id'
  | 'installment'
  | 'installments'
  | 'group_id'
  | 'import_key'
>
export type ImportLink = { id: string; account_id: string; import_key: string }

/** O que vai para o servidor: as linhas marcadas, as parcelas que faltam e as que já existiam. */
export function buildImport(
  rows: ImportRow[],
  accountId: string,
  target: Target,
  data: FinanceData,
): { entries: ImportedEntry[]; links: ImportLink[]; future: number } {
  const entries: ImportedEntry[] = []
  let future = 0
  for (const row of rows) {
    if (!row.include) continue
    const { line, choice } = row
    const kind: EntryKind =
      choice.to === 'payment'
        ? 'payment'
        : choice.to === 'transfer'
          ? 'transfer'
          : line.cents < 0
            ? 'out'
            : 'in'
    const month =
      choice.to === 'bill' || choice.to === 'payment'
        ? choice.month
        : target.kind === 'card'
          ? target.month
          : monthOf(line.day)
    const group = line.installments ? crypto.randomUUID() : null
    const entry: ImportedEntry = {
      kind,
      amount_cents: Math.abs(line.cents),
      description: line.description,
      day: line.day,
      month,
      account_id: accountId,
      category_id: choice.to === 'category' ? choice.id : null,
      bill_id: choice.to === 'bill' ? choice.id : null,
      pays_card_id: choice.to === 'payment' ? choice.cardId : null,
      installment: line.installment,
      installments: line.installments,
      group_id: group,
      import_key: row.key,
    }
    entries.push(entry)
    // As parcelas seguintes já foram compradas: entram nas próximas faturas e, quando a fatura
    // chegar, a linha dela encontra a parcela pelo valor e pelo número.
    if (target.kind !== 'card' || kind !== 'out' || !line.installment || !line.installments) continue
    for (let n = line.installment + 1; n <= line.installments; n++) {
      const when = addMonths(month, n - line.installment)
      const planned = alive(data.entries).some(
        (e) =>
          e.account_id === accountId &&
          e.month === when &&
          e.installment === n &&
          e.installments === line.installments &&
          Math.abs(e.amount_cents - entry.amount_cents) <= 2 &&
          merchantKey(e.description) === merchantKey(line.description),
      )
      if (planned) continue
      entries.push({ ...entry, month: when, installment: n, import_key: null })
      future += 1
    }
  }
  const links = rows.flatMap((row) =>
    // O que já tem chave fica com a dele.
    row.match && !row.match.import_key && !row.include
      ? [{ id: row.match.id, account_id: accountId, import_key: row.key }]
      : [],
  )
  return { entries, links, future }
}
