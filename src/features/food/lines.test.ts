import { describe, expect, it } from 'vitest'

import { createBook } from './book'
import { weekTitle, whole } from './labels'
import { toNumber, toQuantity } from './numbers'
import { stepped, unitsFor, withFood } from './useLines'
import { itemNames } from './words'

const book = createBook([])
const food = (name: string) => {
  const found = book.search(name)[0]
  if (!found) throw new Error(`Sem ${name} na tabela`)
  return found
}

describe('números digitados', () => {
  it('entende milhar, vírgula e unidade; texto não vira zero', () => {
    expect(['2.200', '1.234,5', '12,5 g', '0', ' 90 kcal '].map(toNumber)).toEqual([
      2200, 1234.5, 12.5, 0, 90,
    ])
    expect(['', 'muito', '-3', '1,2,3'].map(toNumber)).toEqual([null, null, null, null])
  })

  it('quantidade aceita fração e recusa zero', () => {
    expect(['2', '1,5', '1/2'].map(toQuantity)).toEqual([2, 1.5, 0.5])
    expect(['', '0', '1/0', 'x'].map(toQuantity)).toEqual([null, null, null, null])
  })

  it('o que aparece na tela arredonda igual ao que fica guardado', () => {
    expect([339.45, 339.44, 1570].map(whole)).toEqual(['340', '339', '1.570'])
  })
})

describe('título da semana', () => {
  it('diz os dois meses quando a semana vira o mês', () => {
    expect(weekTitle('2026-12-21')).toMatchObject({ days: '21 a 27', month: 'dezembro' })
    expect(weekTitle('2026-12-28')).toMatchObject({ days: '28 dez a 3', month: 'janeiro' })
  })
})

describe('linhas de alimentos', () => {
  it('o passo acompanha a medida e nunca chega a zero', () => {
    expect(stepped(null, 'g', true)).toBe(10)
    expect([90, 100, 170].map((n) => stepped(n, 'g', true))).toEqual([100, 150, 200])
    expect([170, 100, 10].map((n) => stepped(n, 'g', false))).toEqual([150, 90, 10])
    expect([null, 0.5, 1, 2].map((n) => stepped(n, 'unidade', true))).toEqual([1, 1, 2, 3])
    expect([3, 1, 0.5].map((n) => stepped(n, 'unidade', false))).toEqual([2, 0.5, 0.5])
  })

  it('trocar o alimento guarda a medida quando ela existe, ou o peso', () => {
    const line = { name: 'Queijo', food: null, qty: 50, unit: 'g', grams: 50 }
    expect(withFood(line, food('queijo minas'))).toMatchObject({ grams: 50 })
    const pot = { name: 'Xablau', food: null, qty: 2, unit: 'pote', grams: null }
    const swapped = withFood(pot, food('ovo'))
    expect(swapped.unit).toBe(food('ovo').units[0]?.[0])
    expect(swapped.grams).toBeGreaterThan(0)
  })

  it('a medida escrita continua na lista, e grama está sempre lá', () => {
    expect(unitsFor(undefined, 'pote')).toEqual(['pote', 'g'])
    expect(unitsFor(undefined, null)).toEqual(['g'])
    expect(unitsFor(food('ovo'), 'g').at(-1)).toBe('g')
  })

  it('o nome da refeição sai dos alimentos', () => {
    expect(itemNames([{ name: 'Estrogonofe de frango' }, { name: 'Arroz' }, { name: 'Vinho' }])).toBe(
      'Estrogonofe de frango, arroz e vinho',
    )
  })
})
