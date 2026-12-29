// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readPluggyConfig } from '../config.ts'
import { fakeFetch } from '../fake-fetch.ts'
import { createPluggyClient, type PluggyTransaction } from '../pluggy/client.ts'
import { createBankHandler, dayOf, lineOf } from './bank.ts'

const API = 'https://api.pluggy.ai'
const APP = 'https://app.exemplo.test'
const CONTA = '11111111-1111-4111-8111-111111111111'
const CARTAO = '22222222-2222-4222-8222-222222222222'

const tx = (patch: Partial<PluggyTransaction> = {}): PluggyTransaction => ({
  id: 'p1',
  providerId: 'banco-1',
  date: '2026-12-20T15:00:00.000Z',
  description: 'Padaria',
  amount: 12.34,
  currencyCode: 'BRL',
  type: 'DEBIT',
  status: 'POSTED',
  ...patch,
})

type Handlers = Parameters<typeof fakeFetch>[0]
function setup(handlers: Handlers = [], { configured = true, now = () => 0 } = {}) {
  const { fetch, requests } = fakeFetch([
    ...handlers,
    { method: 'POST', url: `${API}/auth`, reply: { body: { apiKey: 'chave' } } },
  ])
  const handler = createBankHandler({
    config: { supabaseUrl: 'http://kong:8000', serviceKey: 'x', appUrls: [APP] },
    source: configured
      ? {
          client: createPluggyClient(fetch, { clientId: 'id', clientSecret: 'segredo' }, now),
          itemIds: ['item-1'],
          ownerId: 'dono',
        }
      : null,
    userFromJwt: async (jwt) => ({ 'jwt-dono': 'dono', 'jwt-outro': 'outro' })[jwt] ?? null,
  })
  const call = (body: unknown, jwt = 'jwt-dono') =>
    handler(
      new Request('http://kong:8000/functions/v1/bank', {
        method: 'POST',
        headers: { origin: APP, authorization: `Bearer ${jwt}` },
        body: JSON.stringify(body),
      }),
    )
  return { call, requests }
}
const lines = { action: 'lines', account: CONTA, kind: 'bank', from: '2026-01-01' }

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => vi.restoreAllMocks())

describe('dia', () => {
  it('lê o instante no horário de Brasília e não puxa para trás um dia sem hora', () => {
    expect(dayOf('2026-12-21T01:30:00.000Z')).toBe('2026-12-20')
    expect(dayOf('2026-12-21T00:00:00.000Z')).toBe('2026-12-21')
    expect(dayOf('2026-12-21')).toBe('2026-12-21')
  })
})

describe('lançamento', () => {
  it('na conta, o tipo diz o sentido, venha o valor com sinal ou não', () => {
    expect(lineOf(tx(), 'bank')?.cents).toBe(-1234)
    expect(lineOf(tx({ amount: -12.34 }), 'bank')?.cents).toBe(-1234)
    expect(lineOf(tx({ type: 'CREDIT' }), 'bank')?.cents).toBe(1234)
  })
  it('no cartão, positivo é compra e negativo é pagamento ou estorno', () => {
    expect(lineOf(tx(), 'card')?.cents).toBe(-1234)
    expect(lineOf(tx({ amount: -12.34, type: 'CREDIT' }), 'card')?.cents).toBe(1234)
  })
  it('agendado na conta fica de fora; a fatura aberta do cartão entra', () => {
    expect(lineOf(tx({ status: 'PENDING' }), 'bank')).toBeNull()
    expect(lineOf(tx({ status: 'PENDING' }), 'card')).not.toBeNull()
  })
  it('usa o valor convertido e não inventa câmbio', () => {
    const dolar = { currencyCode: 'USD', amount: 10 }
    expect(lineOf(tx({ ...dolar, amountInAccountCurrency: 55.5 }), 'card')?.cents).toBe(-5550)
    expect(lineOf(tx(dolar), 'card')).toBeNull()
  })
  it('a parcela sem sentido de uma compra cancelada vira linha comum', () => {
    const parcel = (installmentNumber: number, totalInstallments: number) =>
      lineOf(tx({ creditCardMetadata: { installmentNumber, totalInstallments } }), 'card')
    expect(parcel(2, 6)).toMatchObject({ installment: 2, installments: 6 })
    expect(parcel(6, 1)).toMatchObject({ installment: null, installments: null })
  })
})

describe('função bank', () => {
  it('sem sessão recusa, e para outra conta o recurso não existe', async () => {
    const { call, requests } = setup()
    expect((await call({ action: 'accounts' }, 'ruim')).status).toBe(401)
    expect(await (await call({ action: 'accounts' }, 'jwt-outro')).json()).toEqual({ accounts: [] })
    expect((await call(lines, 'jwt-outro')).status).toBe(404)
    expect(requests).toEqual([])
  })

  it('sem configuração responde vazio', async () => {
    const { call } = setup([], { configured: false })
    expect(await (await call({ action: 'accounts' })).json()).toEqual({ accounts: [] })
  })

  it('lista as contas sem número, titular nem CPF', async () => {
    const { call } = setup([
      {
        method: 'GET',
        url: `${API}/items/item-1`,
        reply: { body: { connector: { name: 'MeuPluggy' }, lastUpdatedAt: '2026-12-28T14:46:00Z' } },
      },
      {
        method: 'GET',
        url: `${API}/accounts?itemId=item-1`,
        reply: {
          body: {
            results: [
              {
                id: CONTA,
                type: 'BANK',
                name: 'Conta',
                number: '9999-1',
                owner: 'Ana Souza',
                taxNumber: '111.222.333-44',
                bankData: { transferNumber: '260/0001/9999-1' },
              },
              {
                id: CARTAO,
                type: 'CREDIT',
                name: 'Roxo',
                number: '4321',
                creditData: { balanceCloseDate: '2026-12-16', balanceDueDate: '2026-12-26T00:00:00.000Z' },
              },
            ],
          },
        },
      },
    ])
    const text = await (await call({ action: 'accounts' })).text()
    expect(text).not.toMatch(/9999|4321|Ana|222\.333/)
    expect(JSON.parse(text)).toMatchObject({
      accounts: [
        { id: CONTA, kind: 'bank', code: '260', institution: null, updated_at: '2026-12-28T14:46:00Z' },
        { id: CARTAO, kind: 'card', code: '260', closing_day: 16, due_day: 26 },
      ],
    })
  })

  it('segue o cursor até o fim e só entra uma vez', async () => {
    const { call, requests } = setup([
      {
        method: 'GET',
        url: `${API}/v2/transactions`,
        reply: ({ url }) =>
          new URL(url).searchParams.get('after')
            ? { body: { results: [tx({ providerId: 'b' })], next: null } }
            : { body: { results: [tx({ providerId: 'a' })], next: '?accountId=x&after=a%2Bb%3D' } },
      },
    ])
    const { lines: found } = (await (await call(lines)).json()) as { lines: { ref: string }[] }
    expect(found.map((l) => l.ref)).toEqual(['a', 'b'])
    expect(new URL(requests.at(-1)?.url ?? '').searchParams.get('after')).toBe('a+b=')
    expect(requests.filter((r) => r.url.endsWith('/auth'))).toHaveLength(1)
  })

  it('no cartão traz as faturas com o total do banco', async () => {
    const { call } = setup([
      { method: 'GET', url: `${API}/v2/transactions`, reply: { body: { results: [], next: null } } },
      {
        method: 'GET',
        url: `${API}/bills`,
        reply: { body: { results: [{ id: 'f1', dueDate: '2026-12-26T00:00:00.000Z', totalAmount: 100.1 }] } },
      },
    ])
    expect(await (await call({ ...lines, account: CARTAO, kind: 'card' })).json()).toEqual({
      lines: [],
      bills: [{ id: 'f1', due: '2026-12-26', total_cents: 10_010 }],
    })
  })

  it('separa a chave vencida de uma falha passageira', async () => {
    const vencida = setup([{ method: 'POST', url: `${API}/auth`, reply: { status: 401 } }])
    expect((await vencida.call(lines)).status).toBe(409)
    const fora = setup([{ method: 'GET', url: `${API}/v2/transactions`, reply: { status: 500 } }])
    expect((await fora.call(lines)).status).toBe(502)
  })

  it('renova a chave que caiu antes da hora, uma vez', async () => {
    let tries = 0
    const { call, requests } = setup([
      {
        method: 'GET',
        url: `${API}/v2/transactions`,
        reply: () => (tries++ ? { body: { results: [], next: null } } : { status: 403 }),
      },
    ])
    expect((await call(lines)).status).toBe(200)
    expect(requests.filter((r) => r.url.endsWith('/auth'))).toHaveLength(2)
  })

  it('não repassa conta, dia nem tipo inventados', async () => {
    const { call, requests } = setup()
    for (const patch of [{ account: '../items' }, { from: 'ontem' }, { kind: 'outro' }])
      expect((await call({ ...lines, ...patch })).status).toBe(400)
    expect(requests).toEqual([])
  })
})

describe('configuração', () => {
  const env = (vars: Record<string, string>) => (name: string) => vars[name]
  it('é opcional, mas não pela metade', () => {
    expect(readPluggyConfig(env({}))).toBeNull()
    expect(() => readPluggyConfig(env({ PLUGGY_CLIENT_ID: 'a' }))).toThrow('PLUGGY_CLIENT_SECRET')
    expect(
      readPluggyConfig(
        env({
          PLUGGY_CLIENT_ID: 'a',
          PLUGGY_CLIENT_SECRET: 'b',
          PLUGGY_ITEM_IDS: 'x, y,',
          PLUGGY_OWNER_ID: ' u ',
        }),
      ),
    ).toEqual({ clientId: 'a', clientSecret: 'b', itemIds: ['x', 'y'], ownerId: 'u' })
  })
})
