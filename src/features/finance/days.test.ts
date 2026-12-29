import { describe, expect, it } from 'vitest'

import { coinScale, coinsIn, dayPlan } from './days'
import { bill, entry, finance } from './fixtures'
import { monthView } from './logic'
import { type Entry } from './types'

const TODAY = '2026-12-22'
const DEC = '2026-12-01'
const salary = entry({ kind: 'in', amount_cents: 310_000, day: '2026-12-01' })
const spend = (day: string, amount_cents: number, patch: Partial<Entry> = {}) =>
  entry({ day, amount_cents, ...patch })
const plan = (entries: Entry[], month = DEC, today = TODAY, bills = [] as ReturnType<typeof bill>[]) =>
  dayPlan(monthView(finance({ entries, bills }), month, today), today)

describe('quanto dá para gastar', () => {
  it('reparte o livre pelos dias que faltam, contando hoje', () => {
    expect(plan([salary])).toMatchObject({ days: 31, today: 22, share: 31_000, left: 31_000, next: 31_000 })
  })

  it('gastar hoje desconta de hoje e não mexe na parte dos outros dias', () => {
    const { share, left, next } = plan([salary, spend(TODAY, 10_000)])
    expect([share, left, next]).toEqual([31_000, 21_000, 31_000])
  })

  it('passou do dia: hoje fica negativo e os outros dividem o que sobrou', () => {
    const { left, next } = plan([salary, spend(TODAY, 40_000)])
    expect(left).toBe(-9_000)
    expect(next).toBe(30_000)
  })

  it('conta fixa, paga ou não, já saiu antes de repartir', () => {
    const rent = bill({ id: 'aluguel', amount_cents: 110_000, starts_on: '2026-01-10' })
    const paid = spend('2026-12-10', 110_000, { bill_id: 'aluguel' })
    expect(plan([salary], DEC, TODAY, [rent]).share).toBe(20_000)
    expect(plan([salary, paid], DEC, TODAY, [rent])).toMatchObject({ share: 20_000 })
    expect(plan([salary, paid], DEC, TODAY, [rent]).totals[9]).toBe(0)
  })

  it('no último dia sobra tudo para hoje, e depois não há dia para repartir', () => {
    const last = plan([salary, spend('2026-12-31', 400_000)], DEC, '2026-12-31')
    expect(last).toMatchObject({ share: 310_000, left: -90_000, next: 0 })
  })

  it('gasto já marcado para depois de hoje sai antes de repartir', () => {
    const { share, totals } = plan([salary, spend('2026-12-28', 60_000)])
    expect(share).toBe(25_000)
    expect(totals[27]).toBe(60_000)
  })

  it('sem nada livre a parte é zero, nunca negativa', () => {
    expect(plan([spend('2026-12-10', 5_000)])).toMatchObject({ share: 0, left: 0, next: 0 })
  })

  it('mês que vem divide por todos os dias; mês passado não tem parte', () => {
    const next = entry({ kind: 'in', amount_cents: 62_000, day: '2027-01-01' })
    expect(plan([next], '2027-01-01')).toMatchObject({ today: 0, share: 2_000, left: 2_000, next: 2_000 })
    expect(plan([salary], DEC, '2027-01-10')).toMatchObject({ today: 0, share: 0, left: 0 })
  })
})

describe('quanto dava em cada dia', () => {
  it('sobe depois de um dia sem gasto e cai depois de um dia pesado', () => {
    const { could } = plan([salary, spend('2026-12-02', 110_000)])
    expect(could[0]).toBe(10_000)
    expect(could[1]).toBeCloseTo(310_000 / 30)
    expect(could[2]).toBeCloseTo(200_000 / 29)
    // Hoje e daqui para a frente, a mesma parte.
    expect(could[21]).toBe(20_000)
    expect(could[22]).toBeCloseTo(200_000 / 9)
  })

  it('gasto de outro mês que conta neste fica na ponta mais próxima', () => {
    const { totals } = plan([
      spend('2026-11-28', 1_000, { month: DEC }),
      spend('2027-01-02', 2_000, { month: DEC }),
    ])
    expect([totals[0], totals[30]]).toEqual([1_000, 2_000])
  })
})

describe('quando acaba', () => {
  const heavy = (each: number) => ['2026-12-05', '2026-12-10', '2026-12-15'].map((day) => spend(day, each))

  it('no ritmo de agora, o dia em que o livre termina', () => {
    // 290.000 em 22 dias são 13.182 por dia: 20.000 livres duram um dia.
    expect(plan([salary, ...heavy(290_000 / 3)]).runsOut).toBe(23)
  })

  it('chega ao fim do mês: não diz nada', () => {
    expect(plan([salary, ...heavy(10_000)]).runsOut).toBeNull()
  })

  it('já passou do que entrou: não há dia para dizer', () => {
    expect(plan([salary, ...heavy(110_000)]).runsOut).toBeNull()
  })
})

describe('as moedas', () => {
  it('valem o menor valor em que a pilha de hoje cabe', () => {
    expect(coinScale({ totals: [], share: 11_700, today: 0 }, 180, 16).worth).toBe(2_000)
    expect(coinScale({ totals: [], share: 1_000_000, today: 0 }, 180, 16).worth).toBe(100_000)
  })

  it('dois dias pesados não achatam o mês; três já são o normal', () => {
    const usual = Array.from({ length: 20 }, () => 5_000)
    const two = coinScale({ totals: [...usual, 400_000, 300_000], share: 5_000, today: 1 }, 180, 16)
    const three = coinScale(
      { totals: [...usual, 400_000, 300_000, 300_000], share: 5_000, today: 1 },
      180,
      16,
    )
    expect(two.worth).toBe(coinScale({ totals: usual, share: 5_000, today: 1 }, 180, 16).worth)
    expect(three.worth).toBeGreaterThan(two.worth)
  })

  it('hoje sempre cabe, mesmo sendo o dia mais pesado', () => {
    const { worth, pitch } = coinScale({ totals: [100, 90_000], share: 0, today: 2 }, 180, 16)
    expect((90_000 / worth) * pitch).toBeLessThanOrEqual(180)
  })

  it('inteiras e o pedaço da última', () => {
    expect(coinsIn(5_000, 2_000)).toEqual({ full: 2, rest: 0.5 })
    expect(coinsIn(6_000, 2_000)).toEqual({ full: 3, rest: 0 })
    expect(coinsIn(-100, 2_000)).toEqual({ full: 0, rest: 0 })
  })
})
