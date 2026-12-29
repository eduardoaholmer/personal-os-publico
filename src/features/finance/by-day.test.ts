import { describe, expect, it } from 'vitest'

import { entriesByDay } from './by-day'
import { entry, finance } from './fixtures'

const part = (installment: number, month: string) =>
  entry({
    day: '2026-12-20',
    month,
    amount_cents: 14_000,
    description: 'Tênis',
    account_id: 'cartao',
    group_id: 'g1',
    installment,
    installments: 3,
  })

describe('lançamentos por dia', () => {
  it('conta pelo dia em que aconteceu, o mais novo primeiro', () => {
    const list = entriesByDay(
      finance({
        entries: [
          entry({ id: 'velho', day: '2026-12-02' }),
          entry({ id: 'cedo', day: '2026-12-20', created_at: '2026-12-20T09:00:00Z' }),
          entry({ id: 'tarde', day: '2026-12-20', created_at: '2026-12-20T19:00:00Z' }),
          entry({ id: 'cartao', day: '2026-12-28', month: '2027-01-01', account_id: 'cartao' }),
          entry({ id: 'novembro', day: '2026-11-28', month: '2026-12-01', account_id: 'cartao' }),
          entry({ id: 'apagado', day: '2026-12-03', deleted_at: '2026-12-04T10:00:00Z' }),
        ],
      }),
      '2026-12-01',
    )
    expect(list.map((d) => [d.day, d.items.map((i) => i.entry.id)])).toEqual([
      ['2026-12-28', ['cartao']],
      ['2026-12-20', ['tarde', 'cedo']],
      ['2026-12-02', ['velho']],
    ])
  })

  it('compra parcelada aparece uma vez, com o valor inteiro', () => {
    const parts = [part(2, '2027-02-01'), part(1, '2027-01-01'), part(3, '2027-03-01')]
    const [day] = entriesByDay(finance({ entries: parts }), '2026-12-01')
    expect(day?.items).toHaveLength(1)
    expect(day?.items[0]).toMatchObject({ times: 3, entry: { amount_cents: 42_000, installment: 1 } })
    // Nos meses das outras faturas ela não aparece: a compra foi em dezembro.
    expect(entriesByDay(finance({ entries: parts }), '2027-02-01')).toEqual([])
  })
})
