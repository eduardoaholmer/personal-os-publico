import { describe, expect, it } from 'vitest'

import { dayPlan } from './days'
import { card, entry, finance } from './fixtures'
import { foresee } from './foresee'
import { monthView } from './logic'
import { type Phrase } from './phrase'

const TODAY = '2026-12-22'
const DEC = '2026-12-01'
const data = finance({
  accounts: [card()],
  entries: [
    entry({ kind: 'in', amount_cents: 310_000, day: '2026-12-01' }),
    entry({ amount_cents: 10_000, day: TODAY }),
  ],
})
const say = (patch: Partial<Phrase> = {}): Phrase => ({
  description: 'Jantar',
  cents: 5_000,
  kind: 'out',
  day: TODAY,
  category: null,
  card: null,
  installments: null,
  monthly: null,
  ...patch,
})
const view = monthView(data, DEC, TODAY)
const plan = dayPlan(view, TODAY)
const see = (patch?: Partial<Phrase>, on?: ReturnType<typeof card>) =>
  foresee(say(patch), on, view, plan, TODAY)

describe('o que o lançamento vai fazer', () => {
  it('sem valor não diz nada', () => expect(see({ cents: null })).toBeNull())

  it('hoje: desconta de hoje, e a parte dos outros dias fica igual', () => {
    expect(see()).toMatchObject({ to: 'today', month: DEC, left: 16_000, next: 31_000 })
  })

  it('passa de hoje: os outros dias encolhem', () => {
    expect(see({ cents: 30_000 })).toMatchObject({ to: 'today', left: -9_000, next: 30_000 })
  })

  it('bate com a conta de verdade depois de lançado', () => {
    for (const cents of [5_000, 21_000, 30_000, 400_000]) {
      const after = finance({
        ...data,
        entries: [...data.entries, entry({ amount_cents: cents, day: TODAY })],
      })
      const real = dayPlan(monthView(after, DEC, TODAY), TODAY)
      expect(see({ cents })?.left).toBeCloseTo(real.left)
      expect(see({ cents })?.next).toBeCloseTo(real.next)
    }
  })

  it('outro dia deste mês sai do livre, não de hoje', () => {
    expect(see({ cents: 50_000, day: '2026-12-20' })).toMatchObject({ to: 'day', left: 16_000, next: 26_000 })
  })

  it('outro mês não mexe neste', () => {
    expect(see({ day: '2026-11-30' })).toMatchObject({ to: 'month', month: '2026-11-01', left: 21_000 })
  })

  it('entrada aumenta a parte de cada dia', () => {
    expect(see({ kind: 'in', cents: 100_000 })).toMatchObject({ to: 'income', left: 31_000, next: 41_000 })
  })

  it('no cartão conta na fatura em que cai, dividido', () => {
    // Fecha dia 19: a compra de hoje já é da fatura de janeiro.
    expect(see({ cents: 30_000, installments: 3 }, card())).toMatchObject({
      to: 'card',
      month: '2027-01-01',
      times: 3,
      each: 10_000,
      left: 21_000,
    })
    const before = see({ cents: 30_000, installments: 3, day: '2026-12-10' }, card())
    expect(before).toMatchObject({ month: DEC, next: 30_000 })
  })

  it('todo mês vira conta e sai do livre deste mês', () => {
    const bill = see({ cents: 100_000, monthly: { day: 28, asked: true } })
    expect(bill).toMatchObject({ to: 'bill', month: DEC, times: 1, next: 21_000 })
  })
})
