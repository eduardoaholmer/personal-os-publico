import { describe, expect, it } from 'vitest'

import { readBills, readIncome } from './begin'

const context = { today: '2027-02-14', categories: [], cards: [], history: [] }
const bills = (text: string) => readBills(text, context).map((b) => [b.name, b.cents, b.day])

describe('o que sai todo mês, numa linha', () => {
  it('uma conta por trecho, e a vírgula dos centavos não separa', () => {
    expect(bills('aluguel 2100 dia 5, internet 119,90 dia 10; academia 130 dia 15')).toEqual([
      ['Aluguel', 210_000, '2027-02-05'],
      ['Internet', 11_990, '2027-02-10'],
      ['Academia', 13_000, '2027-02-15'],
    ])
  })

  it('sem dia escrito fica no 10', () => {
    expect(bills('luz 90,50, água 60')).toEqual([
      ['Luz', 9_050, '2027-02-10'],
      ['Água', 6_000, '2027-02-10'],
    ])
  })

  it('dia que o mês não tem fica no último', () => {
    expect(bills('condomínio 480 dia 31')).toEqual([['Condomínio', 48_000, '2027-02-28']])
  })

  it('trecho sem valor não vira conta', () => {
    expect(bills('aluguel, internet 120 dia 10,')).toEqual([['Internet', 12_000, '2027-02-10']])
    expect(bills('')).toEqual([])
  })
})

describe('o que entra', () => {
  it('só o número já basta, e conta desde o começo do mês', () => {
    expect(readIncome('7800', context)).toEqual({
      kind: 'in',
      name: 'Renda',
      cents: 780_000,
      day: '2027-02-01',
    })
    expect(readIncome('7.800,50', context)?.cents).toBe(780_050)
  })

  it('com nome e dia, usa os dois', () => {
    expect(readIncome('salário 7800 dia 5', context)).toMatchObject({ name: 'Salário', day: '2027-02-05' })
  })

  it.each(['', 'nada', '0'])('"%s" não é valor', (text) => expect(readIncome(text, context)).toBeNull())
})
