import { describe, expect, it } from 'vitest'

import { dayLine, whatText } from './day-line'
import { dayPlan } from './days'
import { bill, entry, finance } from './fixtures'
import { monthView } from './logic'
import { plain, round } from './money'

const TODAY = '2026-12-22'
const money = {
  hidden: false,
  full: (c: number) => `R$ ${plain(c)}`,
  round: (c: number) => `R$ ${round(c)}`,
  plain,
}
const data = finance({
  bills: [
    bill({ id: 'luz', name: 'Energia', amount_cents: 18_600, starts_on: '2026-01-22' }),
    bill({ id: 'agua', name: 'Água', amount_cents: 6_000, starts_on: '2026-01-22' }),
    bill({ id: 'net', name: 'Internet', amount_cents: 12_000, starts_on: '2026-01-10' }),
    bill({ id: 'gas', name: 'Gás', amount_cents: 9_000, starts_on: '2026-01-15' }),
  ],
  entries: [
    entry({ kind: 'in', amount_cents: 355_600, day: '2026-12-01' }),
    entry({ amount_cents: 12_000, day: '2026-12-10', bill_id: 'net' }),
    entry({ amount_cents: 2_900, day: TODAY, description: 'Almoço' }),
    entry({ amount_cents: 1_400, day: TODAY, description: 'iFood' }),
    entry({ amount_cents: 90_000, day: '2026-12-05', description: 'Conserto do carro' }),
  ],
})
const line = (day: number, month = '2026-12-01', today = TODAY) => {
  const view = monthView(data, month, today)
  return dayLine(view, dayPlan(view, today), money, day).join(': ')
}

describe('o que teve no dia', () => {
  it('hoje, com o que vence', () => {
    expect(line(22)).toBe('Hoje: R$ 43 em iFood e almoço. Água e Energia vencem hoje.')
  })
  it('dia que passou da parte dele, e dia sem gasto', () => {
    expect(line(5)).toMatch(/^Sábado, 5: R\$ 900 em conserto do carro\. Dava para R\$ \d+\.$/)
    expect(line(21)).toBe('Ontem: nenhum gasto. Sobrou para os dias seguintes.')
  })
  it('conta paga e conta que venceu', () => {
    expect(line(10)).toContain('Já pago: Internet.')
    expect(line(15)).toContain('Gás venceu neste dia.')
  })
  it('dia que vem diz a parte dele', () => {
    expect(line(23)).toMatch(/^Amanhã: R\$ \d+ para gastar\.$/)
  })
  it('mês passado não compara com a parte do dia', () => {
    expect(line(5, '2026-12-01', '2027-01-10')).toBe('Sábado, 5: R$ 900 em conserto do carro.')
  })
})

describe('os nomes', () => {
  const names = (...list: string[]) => whatText(list.map((description) => entry({ description })))
  it('não repete, e junta quando são muitos', () => {
    expect(names('Almoço', 'Almoço', 'Uber')).toBe('almoço e uber')
    expect(names('A1', 'B2', 'C3', 'D4', 'E5')).toBe('A1, B2, C3 e mais 2')
  })
})
