import { describe, expect, it } from 'vitest'

import { type HabitDays } from './logic'
import { habitMap, ropeLayout, ropeOf } from './rope'

/** Terça, 22 dez 2026. A semana (segunda a domingo) vai de 21 a 27. */
const TODAY = '2026-12-22'
const MONDAY = 1
const BACK = 14

const dec = (...days: number[]) => days.map((d) => `2026-12-${String(d).padStart(2, '0')}`)
const range = (from: number, to: number) => dec(...Array.from({ length: to - from + 1 }, (_, i) => from + i))
const habit = (patch: Omit<Partial<HabitDays>, 'done'> & { done?: string[] } = {}): HabitDays => ({
  frequency: 'daily',
  pauses: [],
  starts_on: '2026-12-01',
  ...patch,
  done: new Set(patch.done ?? []),
})
const rope = (h: HabitDays) =>
  ropeOf(h, TODAY, MONDAY, BACK).map((p) => `${p.kind} ${p.from}..${p.to}${p.live ? ' viva' : ''}`)

describe('corda', () => {
  it('todo dia: um tubo por trecho, um furo por falta e a espera de hoje', () => {
    expect(rope(habit({ done: [...range(1, 12), ...range(14, 21)] }))).toEqual([
      'wait 0..0',
      'tube -14..-10',
      'hole -9..-9',
      'tube -8..-1 viva',
    ])
  })

  it('acende conforme fica inteira e some no começo quando vem de antes', () => {
    const [tube] = ropeOf(habit({ done: range(1, 22) }), TODAY, MONDAY, BACK)
    expect(tube).toMatchObject({ kind: 'tube', from: -14, to: 0, fades: true, live: true, end: 1 })
    expect(tube?.start).toBeCloseTo(7 / 21)
  })

  it('dias escolhidos: a linha passa pelos dias livres e para na falta', () => {
    // Seg, qua e sex. Faltou na quarta, 16.
    const h = habit({ frequency: 'days:135', starts_on: '2026-12-09', done: dec(9, 11, 14, 18, 21) })
    expect(rope(h)).toEqual([
      'link -13..-8',
      'link -4..-1 viva',
      'tube -13..-13',
      'tube -11..-11',
      'tube -8..-8',
      'hole -6..-6',
      'tube -4..-4 viva',
      'tube -1..-1 viva',
    ])
  })

  it('por semana: não há furo, e o que falta na semana espera por hoje', () => {
    const h = habit({ frequency: 'week:2', starts_on: '2026-12-14', done: dec(14, 17) })
    expect(rope(h)).toEqual(['link -8..-2 viva', 'wait -1..0', 'tube -8..-8 viva', 'tube -5..-5 viva'])
    expect(rope({ ...h, done: new Set(dec(14, 17, 21, 22)) })).toEqual([
      'link -8..0 viva',
      'tube -8..-8 viva',
      'tube -5..-5 viva',
      'tube -1..0 viva',
    ])
  })

  it('pausa: a linha pontilhada junta os dois lados da mesma corda', () => {
    const pauses = [{ from: '2026-12-18', to: '2026-12-20' }]
    expect(
      rope(habit({ starts_on: '2026-12-15', pauses, done: [...range(15, 17), ...dec(21, 22)] })),
    ).toEqual(['pause -4..-2 viva', 'tube -7..-5 viva', 'tube -1..0 viva'])
  })

  it('nada feito: só os furos, sem espera', () => {
    expect(rope(habit({ starts_on: '2026-12-20' }))).toEqual(['hole -2..-2', 'hole -1..-1'])
  })
})

describe('quanto cabe', () => {
  it('mostra semanas inteiras e nunca aperta os dias que ainda se marcam', () => {
    expect(ropeLayout(0)).toMatchObject({ older: 28 })
    expect(ropeLayout(1080)).toMatchObject({ older: 28, count: 104 })
    expect(ropeLayout(840)).toMatchObject({ older: 14, count: 98 })
    expect(ropeLayout(664)).toMatchObject({ older: 7, count: 0 })
    for (let width = 610; width < 1300; width += 1) {
      const { older, name, count, now, gap } = ropeLayout(width)
      expect(older % 7).toBe(0)
      expect(name + count + gap * (count ? 2 : 1) + now + 7 * 44 + older * 7).toBeLessThanOrEqual(width)
    }
  })
})

describe('mapa', () => {
  it('uma linha por dia da semana, da mais antiga à de hoje', () => {
    const map = habitMap(habit({ starts_on: '2026-01-01', done: dec(21) }), TODAY, MONDAY, 4)
    expect(map).toHaveLength(7)
    expect(map[0]?.map((d) => d.day)).toEqual(['2026-11-30', ...dec(7, 14, 21)])
    expect(map[0]?.at(-1)).toEqual({ day: '2026-12-21', state: 'done', glow: 0 })
    expect(map[1]?.at(-1)).toMatchObject({ day: TODAY, state: 'open' })
    expect(map[2]?.at(-1)).toMatchObject({ day: '2026-12-23', state: 'before' })
  })

  it('hábito novo começa na primeira coluna', () => {
    const map = habitMap(habit({ starts_on: '2026-12-16', done: dec(17, 18) }), TODAY, MONDAY, 26)
    expect(map[0]?.[0]).toMatchObject({ day: '2026-12-14', state: 'before' })
    expect(map[2]?.[0]).toMatchObject({ day: '2026-12-16', state: 'missed' })
    expect(map[4]?.[0]).toMatchObject({ day: '2026-12-18', state: 'done', glow: 1 / 21 })
  })
})
