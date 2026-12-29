import { describe, expect, it } from 'vitest'

import { billMonth, choiceOf, choiceValue, paymentMonth, readChoice } from './choices'
import { bill, card, entry } from './fixtures'
import { type Choice } from './match'
import { habitual } from './merchants'

describe('a que mês pertence um pagamento', () => {
  it('conta: o vencimento mais perto do dia pago, mesmo virando o mês', () => {
    const rent = bill({ starts_on: '2026-01-05' })
    expect(billMonth(rent, '2026-12-04')).toBe('2026-12-01')
    expect(billMonth(rent, '2026-12-30')).toBe('2027-01-01')
    expect(billMonth(rent, '2026-12-12')).toBe('2026-12-01')
  })

  it('conta que já terminou ou ainda não começou não tem mês', () => {
    expect(billMonth(bill({ starts_on: '2026-01-05', ends_on: '2026-03-05' }), '2026-12-05')).toBeNull()
    expect(billMonth(bill({ starts_on: '2027-06-05' }), '2026-12-05')).toBeNull()
  })

  it('fatura: a que vence mais perto', () => {
    expect(paymentMonth(card(), '2026-12-24')).toBe('2026-12-01')
    expect(paymentMonth(card({ due_day: 3 }), '2026-12-31')).toBe('2027-01-01')
  })
})

describe('para onde vai', () => {
  const internet = bill({ id: 'internet' })
  const lists = { bills: [internet], cards: [card()] }
  const back = (choice: Choice) => readChoice(choiceValue(choice), '2026-12-23', lists)

  it('cada escolha vai para o campo e volta igual', () => {
    const all: Choice[] = [
      { to: 'none' },
      { to: 'transfer' },
      { to: 'category', id: 'mercado' },
      { to: 'bill', id: 'internet', month: '2026-12-01' },
      { to: 'payment', cardId: 'cartao', month: '2026-12-01' },
      { to: 'payment', cardId: null, month: '2026-12-01' },
    ]
    for (const choice of all) expect(back(choice)).toEqual(choice)
  })

  it('lê a escolha de um lançamento que já existe', () => {
    expect(choiceOf(entry({ kind: 'transfer' }))).toEqual({ to: 'transfer' })
    expect(choiceOf(entry({ category_id: 'mercado' }))).toEqual({ to: 'category', id: 'mercado' })
    expect(choiceOf(entry({ bill_id: 'internet', month: '2026-11-01' }))).toEqual({
      to: 'bill',
      id: 'internet',
      month: '2026-11-01',
    })
    expect(choiceOf(entry({ kind: 'payment', pays_card_id: 'cartao' }))).toMatchObject({
      to: 'payment',
      cardId: 'cartao',
    })
    expect(choiceOf(entry())).toEqual({ to: 'none' })
  })
})

describe('você lança sempre', () => {
  const today = '2026-12-22'
  const names = (entries: Parameters<typeof habitual>[0], count?: number) =>
    habitual(entries, today, count).map((e) => [e.description, e.amount_cents])

  it('mostra o que se repete, do mais comum ao menos, com o último valor', () => {
    expect(
      names([
        entry({ description: 'Padaria', amount_cents: 900, day: '2026-12-02' }),
        entry({ description: 'PADARIA 0123', amount_cents: 1200, day: '2026-12-20' }),
        entry({ description: 'Almoço', amount_cents: 3000, day: '2026-12-01' }),
        entry({ description: 'Almoço', amount_cents: 3400, day: '2026-12-21' }),
        entry({ description: 'Almoço', amount_cents: 3200, day: '2026-12-10' }),
        entry({ description: 'Cinema', day: '2026-12-14' }),
      ]),
    ).toEqual([
      ['Almoço', 3400],
      ['PADARIA 0123', 1200],
    ])
  })

  it('ignora conta fixa, parcela, entrada, apagado e o que passou de 90 dias', () => {
    const twice = (patch: Parameters<typeof entry>[0]) => [entry(patch), entry(patch)]
    expect(
      names([
        ...twice({ description: 'Aluguel', bill_id: 'b1' }),
        ...twice({ description: 'Tênis', installment: 1, installments: 2 }),
        ...twice({ description: 'Salário', kind: 'in' }),
        ...twice({ description: 'Engano', deleted_at: '2026-12-20T00:00:00Z' }),
        ...twice({ description: 'Antigo', day: '2026-09-01' }),
      ]),
    ).toEqual([])
  })

  it('respeita a quantidade pedida', () => {
    const many = ['Pão', 'Café', 'Feira', 'Banca'].flatMap((description) => [
      entry({ description }),
      entry({ description }),
    ])
    expect(names(many)).toHaveLength(3)
    expect(names(many, 1)).toHaveLength(1)
  })
})
