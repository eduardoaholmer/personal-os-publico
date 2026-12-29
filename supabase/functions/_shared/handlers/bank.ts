import { type ServerConfig } from '../config.ts'
import { bearer, corsHeaders, json } from '../http.ts'
import {
  PluggyAccessError,
  type PluggyAccount,
  type PluggyClient,
  type PluggyTransaction,
} from '../pluggy/client.ts'

export type BankSource = { client: PluggyClient; itemIds: string[]; ownerId: string }
export type BankDeps = {
  config: ServerConfig
  /** Nulo enquanto a Pluggy não estiver configurada. */
  source: BankSource | null
  userFromJwt: (jwt: string) => Promise<string | null>
}

/** Uma conta ou cartão do banco. Sem número, titular nem CPF. */
export type BankAccount = {
  id: string
  kind: 'bank' | 'card'
  name: string
  /** Código do banco (260 = Nubank), quando a Pluggy informa. */
  code: string | null
  institution: string | null
  closing_day: number | null
  due_day: number | null
  updated_at: string | null
}
export type BankLine = {
  /** O id que o próprio banco dá; o da Pluggy muda quando a fatura fecha. */
  ref: string | null
  day: string
  /** Positivo entrou, negativo saiu. */
  cents: number
  description: string
  installment: number | null
  installments: number | null
  bill_id: string | null
}
export type BankBill = { id: string; due: string; total_cents: number }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/
const BRAZIL = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })

/** Meia-noite em ponto (UTC) é um dia sem hora; o resto é um instante, lido no horário de Brasília. */
export function dayOf(date: string): string {
  return /^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0+)?Z)?$/.test(date)
    ? date.slice(0, 10)
    : BRAZIL.format(Date.parse(date))
}

const dayNumber = (date: string | null | undefined) => (date ? Number(dayOf(date).slice(8, 10)) : null)

/** Nulo no que não é lançamento em reais: agendado, bloqueado, sem valor ou em outra moeda sem conversão. */
export function lineOf(t: PluggyTransaction, kind: 'bank' | 'card'): BankLine | null {
  // Na conta, pendente é agendado ou bloqueado: ainda não saiu. No cartão, é a fatura aberta.
  if (kind === 'bank' && t.status === 'PENDING') return null
  const amount = t.amountInAccountCurrency ?? (t.currencyCode === 'BRL' ? t.amount : null)
  if (amount === null) return null
  const size = Math.round(Math.abs(amount) * 100)
  if (!size) return null
  // No cartão quem diz o sentido é o sinal (positivo é compra); na conta, o tipo.
  const spent = kind === 'card' ? t.amount > 0 : t.type === 'DEBIT'
  const card = t.creditCardMetadata
  const [n, total] = [card?.installmentNumber ?? 0, card?.totalInstallments ?? 0]
  // Compra cancelada chega como "6 de 1": isso não é parcela, e o banco de dados recusaria.
  const parcel = total >= 2 && total <= 99 && n >= 1 && n <= total
  return {
    ref: t.providerId ?? null,
    day: dayOf(t.date),
    cents: spent ? -size : size,
    description: t.description,
    installment: parcel ? n : null,
    installments: parcel ? total : null,
    bill_id: card?.billId ?? null,
  }
}

const codeOf = (account: PluggyAccount) =>
  /^(\d{3})\//.exec(account.bankData?.transferNumber ?? '')?.[1] ?? null

export function createBankHandler({ config, source, userFromJwt }: BankDeps) {
  async function accountsOf({ client }: BankSource, itemId: string): Promise<BankAccount[]> {
    const [item, accounts] = await Promise.all([
      // Só dá o nome e a hora: sem isso a lista ainda serve.
      client.item(itemId).catch(() => null),
      client.accounts(itemId),
    ])
    const code = accounts.map(codeOf).find(Boolean) ?? null
    const connector = item?.connector?.name ?? null
    return accounts.map((a) => ({
      id: a.id,
      kind: a.type === 'CREDIT' ? 'card' : 'bank',
      name: a.marketingName || a.name,
      code: codeOf(a) ?? code,
      institution: connector && !/pluggy/i.test(connector) ? connector : null,
      closing_day: dayNumber(a.creditData?.balanceCloseDate),
      due_day: dayNumber(a.creditData?.balanceDueDate),
      updated_at: item?.lastUpdatedAt ?? null,
    }))
  }

  return async function handle(req: Request): Promise<Response> {
    const cors = { ...corsHeaders(req.headers.get('origin'), config.appUrls), 'Cache-Control': 'no-store' }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'rota' }, 404, cors)

    const jwt = bearer(req)
    const userId = jwt ? await userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    // As chaves são de uma pessoa só. Para as outras contas, o recurso não existe.
    const mine = source && source.ownerId === userId ? source : null
    if (body.action === 'accounts' && !mine) return json({ accounts: [] }, 200, cors)
    if (!mine) return json({ error: 'desligado' }, 404, cors)

    try {
      if (body.action === 'accounts') {
        const lists = await Promise.all(mine.itemIds.map((id) => accountsOf(mine, id)))
        return json({ accounts: lists.flat() }, 200, cors)
      }
      if (body.action === 'lines') {
        const { account, kind, from } = body
        if (typeof account !== 'string' || !UUID.test(account)) return json({ error: 'conta' }, 400, cors)
        if (typeof from !== 'string' || !DAY.test(from)) return json({ error: 'dia' }, 400, cors)
        if (kind !== 'bank' && kind !== 'card') return json({ error: 'tipo' }, 400, cors)
        const [transactions, bills] = await Promise.all([
          mine.client.transactions(account, from),
          kind === 'card' ? mine.client.bills(account) : [],
        ])
        return json(
          {
            lines: transactions.map((t) => lineOf(t, kind)).filter((line) => line !== null),
            bills: bills.map((b): BankBill => ({
              id: b.id,
              due: dayOf(b.dueDate),
              total_cents: Math.round(b.totalAmount * 100),
            })),
          },
          200,
          cors,
        )
      }
      return json({ error: 'acao' }, 400, cors)
    } catch (error) {
      // Só o motivo: valor, descrição e chave nunca vão para o registro.
      console.error('bank', error instanceof Error ? error.message : 'falha')
      return error instanceof PluggyAccessError
        ? json({ error: 'acesso' }, 409, cors)
        : json({ error: 'falha' }, 502, cors)
    }
  }
}
