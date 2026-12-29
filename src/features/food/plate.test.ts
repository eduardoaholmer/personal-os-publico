import { describe, expect, it } from 'vitest'

import { groupOf } from './aisles'
import { createBook } from './book'
import { inMeal, until } from './labels'
import { type DayCount, type Slot, type SlotStatus } from './logic'
import { readFoods, toIngredient } from './phrase'
import { groupIn, labelAt, plateScale, slicePath, slicesOf } from './plate'
import { dayLine, plainDayLine } from './readiness'
import { type Entry, type Meal, type Nums } from './types'

const book = createBook([])
const items = (text: string) => readFoods(text, book).map(toIngredient)
const width = (s: { from: number; to: number }) => Math.round(s.to - s.from)

describe('o prato', () => {
  it('cada fatia tem o tamanho do peso, e as fatias fecham a volta', () => {
    const slices = slicesOf(items('100 g de arroz, 100 g de feijão, 200 g de frango'), book)
    expect(slices.map(width)).toEqual([90, 90, 180])
    expect(slices.map((s) => s.group)).toEqual(['grain', 'grain', 'meat'])
    expect(slices[0]?.from).toBe(0)
    expect(slices.at(-1)?.to).toBe(360)
  })

  it('um fio de azeite também aparece, e o tempero não', () => {
    const slices = slicesOf(items('300 g de arroz, 3 g de azeite, sal'), book)
    expect(slices).toHaveLength(2)
    expect(width(slices[1] ?? { from: 0, to: 0 })).toBeGreaterThan(15)
  })

  it('sem quantidade, o ingrediente entra do tamanho do mais leve', () => {
    const [rice, salad, meat] = slicesOf(items('200 g de arroz, salada, 100 g de frango'), book)
    expect(width(salad ?? { from: 0, to: 0 })).toBe(width(meat ?? { from: 0, to: 0 }))
    expect(width(rice ?? { from: 0, to: 0 })).toBe(180)
    expect(slicesOf(items('arroz, feijão'), book).map(width)).toEqual([180, 180])
    expect(slicesOf([], book)).toEqual([])
  })

  it('o que falta em casa é marcado, e cada fatia tem uma identidade', () => {
    const list = items('100 g de arroz, 1 tomate, 2 tomates')
    const slices = slicesOf(list, book, (i) => book.buyName(i) === 'Tomate')
    expect(slices.map((s) => s.missing)).toEqual([false, true, true])
    expect(new Set(slices.map((s) => s.key)).size).toBe(3)
  })

  it('mais de dez ingredientes: os mais leves viram uma fatia só', () => {
    const text = Array.from({ length: 13 }, (_, i) => `${20 + i * 10} g de coisa${i}`).join(', ')
    const slices = slicesOf(items(text), book)
    expect(slices).toHaveLength(10)
    expect(slices.at(-1)).toMatchObject({ label: 'Outros', group: 'other', to: 360 })
  })

  it('a cor vem da tabela ou, sem ela, do nome', () => {
    const group = (text: string) => items(text).map((i) => groupIn(i, book))[0]
    expect(
      ['alface', 'banana', 'ovo', 'queijo minas', 'pão francês', 'tapioca', 'azeite'].map(group),
    ).toEqual(['veg', 'veg', 'meat', 'meat', 'grain', 'grain', 'other'])
    expect(
      ['Iogurte da fazenda', 'Granola da casa', 'Doce de leite', 'Molho da casa'].map((n) => groupOf(n)),
    ).toEqual(['meat', 'grain', 'other', 'other'])
  })

  it('o contorno nunca sai do prato, e um ingrediente só é o círculo inteiro', () => {
    const numbers = (path: string) => [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number)
    for (const to of [20, 90, 200, 340])
      expect(numbers(slicePath({ from: 0, to }, 36, 2.9)).every((n) => n >= 0 && n <= 100)).toBe(true)
    expect(slicePath({ from: 0, to: 360 }, 36, 2.9)).toContain('A36 36 0 1 1')
  })

  it('o nome só é escrito na fatia onde cabe', () => {
    const slice = { key: 'a', label: 'Arroz', group: 'grain' as const, missing: false }
    expect(labelAt({ ...slice, from: 0, to: 120 })).not.toBeNull()
    expect(labelAt({ ...slice, from: 0, to: 30 })).toBeNull()
    expect(labelAt({ ...slice, label: 'Hambúrguer', from: 0, to: 40 })).toBeNull()
  })

  it('mais calorias, prato maior; sem conta, todos iguais', () => {
    expect(plateScale(720)).toBe(1)
    expect(plateScale(2000)).toBe(1)
    expect(plateScale(100)).toBe(0.66)
    expect(plateScale(null)).toBe(plateScale(undefined))
  })
})

describe('o dia numa frase', () => {
  const clock = { today: '2026-12-22', time: '17:00' }
  const slot = (status: SlotStatus, at_time = '20:00', planned = status !== 'empty') =>
    ({
      day: clock.today,
      status,
      name: '',
      dish: null,
      meal: { name: 'Jantar', at_time } as Meal,
      entry: planned ? ({ place: 'home' } as Entry) : null,
    }) satisfies Slot
  const day = (slots: Slot[], eaten = 0, ahead = 0, uncounted = 0): DayCount => ({
    day: clock.today,
    eaten: [eaten, 0, 0, 0] satisfies Nums,
    ahead: [ahead, 0, 0, 0] satisfies Nums,
    parts: slots.map((s) => ({ slot: s, count: null })),
    uncounted,
    complete: false,
  })
  const line = (slots: Slot[], eaten = 0, ahead = 0, uncounted = 0, goal: number | null = 2000) =>
    dayLine(day(slots, eaten, ahead, uncounted), goal, clock)

  it('diz como o dia fecha, e só chama de completo o que foi todo contado', () => {
    expect(line([slot('done'), slot('next')], 400, 600)).toBe('Com o plano, o dia fecha em 1.000')
    expect(line([slot('done'), slot('next')], 400, 600, 1)).toBe('Com o plano, o dia fecha em ao menos 1.000')
    expect(line([slot('done')], 1970)).toBe('Dia completo, na meta')
    expect(line([slot('done')], 1500)).toBe('Dia completo, 500 abaixo da meta')
    expect(line([slot('done')], 2300)).toBe('Dia completo, 300 acima da meta')
    expect(line([slot('done')], 1500, 0, 0, null)).toBe('Dia completo')
    expect(line([slot('done')], 1500, 0, 1)).toBe('Tudo marcado, 1 refeição sem conta')
  })

  it('diz o que falta quando o plano não soma nada', () => {
    expect(line([slot('done'), slot('next', '20:00', false)], 400)).toBe('O resto do dia está sem plano')
    expect(line([slot('next', '20:00', false)])).toBe('Nada marcado ainda')
    expect(line([slot('done'), slot('next')], 400, 0, 1)).toBe('O que falta comer está sem conta')
    expect(line([slot('done'), slot('late', '12:30')], 400)).toBe('Falta marcar 1 refeição')
    expect(line([slot('empty', '07:30'), slot('late', '12:30')])).toBe('Falta marcar 2 refeições')
  })

  it('com as calorias desligadas, fala da próxima refeição', () => {
    expect(plainDayLine([slot('done'), slot('next')], clock)).toBe('A próxima é jantar, 20:00')
    expect(plainDayLine([slot('done')], clock)).toBe('Dia completo')
    expect(plainDayLine([slot('done'), slot('late', '12:30')], clock)).toBe('Falta marcar 1 refeição')
  })

  it('o nome da refeição e quanto falta para ela', () => {
    const named = (name: string) => inMeal({ ...slot('next'), meal: { name } as Meal })
    expect(['Almoço', 'Ceia', 'Refeição da tarde', 'Café da manhã'].map(named)).toEqual([
      'no almoço',
      'na ceia',
      'na refeição da tarde',
      'no café da manhã',
    ])
    expect([until('12:30', '11:50'), until('12:30', '12:30'), until('20:00', '17:40')]).toEqual([
      'em 40 min',
      'agora',
      'em 2 h',
    ])
  })
})
