import { describe, expect, it } from 'vitest'

import { bank, bill, card, category, entry, finance } from './fixtures'
import { freeLimit, invoice, monthView, split } from './logic'
import { toCents } from './money'
import { dueIn, invoiceDue, invoiceMonth } from './months'

const TODAY = '2026-12-22'
const DEC = '2026-12-01'

describe('dinheiro', () => {
  it.each([
    ['1.234,56', 123456],
    ['82,4', 8240],
    ['1234.56', 123456],
    ['1.200', 120000],
    ['1,200.50', 120050],
    ['R$ 50', 5000],
    ['-36,50', -3650],
    ['− 36,50', -3650],
    ['36,50-', -3650],
    ['0,05', 5],
  ])('%s', (text, cents) => expect(toCents(text)).toBe(cents))
  it.each(['', 'abc', '12a', '1-2'])('"%s" não é valor', (text) => expect(toCents(text)).toBeNull())
})

describe('meses e vencimentos', () => {
  it('a compra conta no mês em que a fatura vence', () => {
    const same = card({ closing_day: 19, due_day: 26 })
    expect(invoiceMonth('2026-12-18', same)).toBe('2026-12-01')
    // No dia do fechamento a compra já é da próxima.
    expect(invoiceMonth('2026-12-19', same)).toBe('2027-01-01')
    // Fecha dia 28 e vence dia 5: vence sempre no mês seguinte ao fechamento.
    const next = card({ closing_day: 28, due_day: 5 })
    expect(invoiceMonth('2026-12-10', next)).toBe('2027-01-01')
    expect(invoiceMonth('2026-12-28', next)).toBe('2027-02-01')
  })

  it('fechamento no dia 31 respeita os meses menores', () => {
    const last = card({ closing_day: 31, due_day: 10 })
    expect(invoiceMonth('2027-02-27', last)).toBe('2027-03-01')
    expect(invoiceMonth('2027-02-28', last)).toBe('2027-04-01')
    expect(invoiceDue('2027-02-01', card({ due_day: 30 }))).toBe('2027-02-28')
  })

  it('conta repete no mesmo dia, sem perder o 31', () => {
    const rent = bill({ starts_on: '2026-01-31' })
    expect(dueIn(rent, '2026-02-01')).toBe('2026-02-28')
    expect(dueIn(rent, '2026-03-01')).toBe('2026-03-31')
    expect(dueIn(rent, '2025-12-01')).toBeNull()
    expect(dueIn(bill({ starts_on: '2026-01-10', every_months: 3 }), '2026-04-01')).toBe('2026-04-10')
    expect(dueIn(bill({ starts_on: '2026-01-10', every_months: 3 }), '2026-05-01')).toBeNull()
    expect(dueIn(bill({ starts_on: '2026-01-10', every_months: 0 }), '2027-01-01')).toBeNull()
    expect(dueIn(bill({ starts_on: '2026-01-10', ends_on: '2026-03-10' }), '2026-04-01')).toBeNull()
  })
})

/** O mês do desenho, em miniatura: tudo o que muda o "livre" aparece uma vez. */
const rent = bill({ id: 'aluguel', name: 'Aluguel', amount_cents: 140_000, starts_on: '2026-01-10' })
const net = bill({ id: 'internet', name: 'Internet', amount_cents: 11_990, starts_on: '2026-01-23' })
const month = finance({
  accounts: [card(), bank()],
  categories: [
    category({ id: 'mercado', limit_cents: 50_000 }),
    category({ id: 'transporte', limit_cents: 10_000 }),
    category({ id: 'lazer', limit_cents: 40_000 }),
  ],
  bills: [rent, net],
  entries: [
    entry({ kind: 'in', amount_cents: 500_000, day: '2026-12-01', description: 'Salário' }),
    entry({ amount_cents: 145_000, day: '2026-12-10', bill_id: 'aluguel' }),
    entry({ amount_cents: 15_000, day: '2026-12-03', category_id: 'mercado' }),
    entry({ amount_cents: 15_000, day: '2026-12-09', category_id: 'mercado' }),
    entry({ amount_cents: 14_000, day: '2026-12-20', category_id: 'mercado' }),
    entry({ amount_cents: 11_240, day: '2026-12-21', category_id: 'transporte', account_id: 'conta' }),
    entry({
      amount_cents: 30_000,
      day: '2026-11-25',
      month: DEC,
      account_id: 'cartao',
      category_id: 'lazer',
    }),
    entry({ kind: 'in', amount_cents: 5_000, day: '2026-12-02', account_id: 'cartao', category_id: 'lazer' }),
    entry({ kind: 'transfer', amount_cents: 99_999, day: '2026-12-05' }),
    entry({ amount_cents: 77_777, day: '2026-12-05', deleted_at: '2026-12-06T10:00:00Z' }),
    entry({ amount_cents: 9_000, day: '2026-12-20', month: '2027-01-01', account_id: 'cartao' }),
  ],
})

describe('os números do mês', () => {
  const view = monthView(month, DEC, TODAY)

  it('fecham: entrou = contas fixas + dia a dia + cartão + livre', () => {
    expect(view).toMatchObject({ income: 500_000, fixed: 145_000 + 11_990, daily: 55_240, card: 25_000 })
    expect(view.free).toBe(view.income - view.fixed - view.daily - view.card)
    expect(view.spent).toBe(view.daily + view.card)
  })

  it('a conta paga vale o que foi pago; a aberta, o esperado', () => {
    expect(view.dues.map((d) => [d.name, d.cents, d.paidBy.length])).toEqual([
      ['Aluguel', 145_000, 1],
      ['Internet', 11_990, 0],
      ['Fatura do cartão', 25_000, 0],
    ])
    expect(view.toPay).toBe(36_990)
  })

  it('o ritmo diz como o mês fecha', () => {
    expect(view.pace).toBeCloseTo(55_240 / 22)
    expect(view.closes).toBe(Math.round(view.free - (55_240 / 22) * 9))
  })

  it('categorias ficam na ordem da pessoa, com o dia a dia e o cartão de cada uma', () => {
    const placed = {
      ...month,
      categories: [
        category({ id: 'mercado', limit_cents: 50_000, position: 2 }),
        category({ id: 'transporte', limit_cents: 10_000, position: 3 }),
        category({ id: 'lazer', limit_cents: 40_000, position: 1 }),
      ],
      entries: [...month.entries, entry({ amount_cents: 2_000, day: '2026-12-11' })],
    }
    const list = monthView(placed, DEC, TODAY).categories
    expect(list.map((c) => [c.category?.id, c.status, c.daily, c.card])).toEqual([
      ['lazer', 'ok', 0, 25_000],
      ['mercado', 'near', 44_000, 0],
      ['transporte', 'over', 11_240, 0],
      [undefined, 'none', 2_000, 0],
    ])
    // Compra no cartão não vira ritmo: o que comprar agora cai na próxima fatura.
    expect(list[0]).toMatchObject({ spent: 25_000, forecast: 25_000 })
  })

  it('com poucos dias não inventa previsão', () => {
    const early = monthView(month, DEC, '2026-12-03')
    expect(early.pace).toBeNull()
    expect(early.closes).toBe(early.free)
  })

  it('entrada esperada conta como livre e troca pelo valor recebido', () => {
    const salary = bill({
      id: 'salario',
      kind: 'in',
      name: 'Salário',
      amount_cents: 500_000,
      starts_on: '2026-01-05',
    })
    const waiting = monthView(finance({ bills: [salary] }), DEC, '2026-12-02')
    expect(waiting).toMatchObject({ received: 0, expected: 500_000, free: 500_000 })
    const got = entry({ kind: 'in', amount_cents: 512_000, day: '2026-12-04', bill_id: 'salario' })
    const paid = monthView(finance({ bills: [salary], entries: [got] }), DEC, TODAY)
    expect(paid).toMatchObject({ received: 512_000, expected: 0, free: 512_000 })
  })
})

describe('cartão', () => {
  const pays = (patch = {}) =>
    entry({ kind: 'payment', amount_cents: 25_000, day: '2026-12-26', pays_card_id: 'cartao', ...patch })

  it('pagar a fatura não soma de novo', () => {
    const before = monthView(month, DEC, '2026-12-27')
    const after = monthView({ ...month, entries: [...month.entries, pays()] }, DEC, '2026-12-27')
    expect(after.free).toBe(before.free)
    expect(after.toPay).toBe(before.toPay - 25_000)
  })

  it('sem as compras aqui, o pagamento é o gasto', () => {
    const only = finance({ accounts: [card()], entries: [pays()] })
    expect(monthView(only, DEC, TODAY).card).toBe(25_000)
    expect(monthView(finance({ entries: [pays({ pays_card_id: null })] }), DEC, TODAY).card).toBe(25_000)
    // Chegaram as compras: vale a soma delas, uma vez só.
    const both = finance({
      accounts: [card()],
      entries: [pays({ pays_card_id: null }), entry({ amount_cents: 25_000, account_id: 'cartao' })],
    })
    expect(monthView(both, DEC, TODAY).card).toBe(25_000)
  })

  it('cartão apagado continua contando no que passou', () => {
    const gone = { ...month, accounts: [card({ deleted_at: '2026-12-20T10:00:00Z' }), bank()] }
    expect(monthView(gone, DEC, TODAY).card).toBe(25_000)
  })

  it('situação da fatura e limite livre', () => {
    expect(invoice(month, card(), DEC, TODAY)).toMatchObject({
      status: 'closed',
      cents: 25_000,
      due: '2026-12-26',
    })
    expect(invoice(month, card(), '2027-01-01', TODAY).status).toBe('open')
    expect(invoice(month, card(), '2027-02-01', TODAY).status).toBe('later')
    expect(freeLimit(month, card(), TODAY)).toBe(500_000 - 25_000 - 9_000)
    const paid = { ...month, entries: [...month.entries, pays()] }
    expect(freeLimit(paid, card(), TODAY)).toBe(500_000 - 9_000)
  })

  it('parcelas somam o total', () => {
    expect(split(10_000, 3)).toEqual([3334, 3333, 3333])
    expect(split(10_000, 3).reduce((a, b) => a + b)).toBe(10_000)
  })
})
