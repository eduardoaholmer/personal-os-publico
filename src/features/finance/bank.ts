import { useMutation, useQuery } from '@tanstack/react-query'

import { getSupabase } from '@/lib/supabase'
import { addDays, localDateKey } from '@/lib/dates'

import { type CardDays, invoiceMonth, monthOf } from './months'
import { BANKS, installmentOf, type Statement, StatementError, type StatementLine, tidy } from './statement'

/** O extrato direto do banco, pela função `bank`. As chaves ficam no servidor; aqui só chega o que ler. */

export type BankAccount = {
  id: string
  kind: 'bank' | 'card'
  name: string
  code: string | null
  institution: string | null
  closing_day: number | null
  due_day: number | null
  updated_at: string | null
}
type Line = Omit<StatementLine, 'invoice' | 'ref'> & { ref: string | null; bill_id: string | null }
type Bill = { id: string; due: string; total_cents: number }

export type LiveStatement = Statement & {
  account: BankAccount
  /** O total de cada fatura fechada, pelo banco, no mês em que vence. */
  totals: Record<string, number>
}

/** A Pluggy guarda até 12 meses. */
const DAYS = 365

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>('bank', { body })
  if (!error && data) return data
  const status = (error as { context?: { status?: number } } | null)?.context?.status
  if (status === 502)
    throw new StatementError(
      'O banco não respondeu agora. Tente de novo daqui a pouco, ou importe por arquivo.',
    )
  if (status === 409)
    throw new StatementError(
      'A Pluggy recusou a chave de acesso. Ela vence de tempos em tempos: gere um secret novo no Passport e troque no Supabase.',
    )
  throw error ?? new Error('Resposta vazia do servidor.')
}

export const bankLabel = (account: BankAccount) =>
  BANKS[String(Number(account.code))] ?? account.institution ?? account.name

export function toStatement(
  account: BankAccount,
  { lines, bills }: { lines: Line[]; bills: Bill[] },
): LiveStatement {
  const months = new Map(bills.map((bill) => [bill.id, monthOf(bill.due)]))
  return {
    format: 'live',
    kind: account.kind,
    bank: bankLabel(account),
    account,
    totals: Object.fromEntries(bills.map((bill) => [monthOf(bill.due), bill.total_cents])),
    lines: lines.map(({ bill_id, ...line }) => {
      // O Nubank separa o tipo e o nome com uma barra: "Transferência enviada|ANA SILVA".
      const text = tidy(
        line.description
          .replace(/\s*\|\s*/g, ' - ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      const clean = { ...line, description: text || (line.cents < 0 ? 'Saída' : 'Entrada') }
      const parsed = account.kind === 'card' ? installmentOf(clean) : clean
      return {
        ...parsed,
        // O número do banco vale mais que o escrito no texto.
        installment: line.installment ?? parsed.installment,
        installments: line.installments ?? parsed.installments,
        invoice: (bill_id && months.get(bill_id)) || null,
      }
    }),
  }
}

/** A fatura de uma linha: a que o banco disse ou, enquanto está aberta, a que recebe compras daquele dia. */
export const invoiceOf = (line: StatementLine, days: CardDays) => line.invoice ?? invoiceMonth(line.day, days)

/** As contas ligadas. A chave começa com `finance_`: nada disto fica guardado no aparelho. */
export function useBankAccounts(enabled: boolean) {
  return useQuery({
    queryKey: ['finance_bank'],
    queryFn: async () => (await ask<{ accounts: BankAccount[] }>({ action: 'accounts' })).accounts,
    enabled,
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export function useBankStatement() {
  return useMutation({
    mutationFn: async (account: BankAccount) => {
      const from = addDays(localDateKey(new Date()), -DAYS)
      const found = await ask<{ lines: Line[]; bills: Bill[] }>({
        action: 'lines',
        account: account.id,
        kind: account.kind,
        from,
      })
      const statement = toStatement(account, found)
      if (!statement.lines.length) throw new StatementError('O banco ainda não mandou nenhum lançamento.')
      return statement
    },
  })
}
