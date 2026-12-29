import { describe, expect, it } from 'vitest'

import {
  conflictsOf,
  type DayWindow,
  dayWindowOf,
  deadlinesOf,
  DEFAULT_WINDOW,
  freeMinutes,
  gapsOf,
  hasDeadline,
  minutesBySpace,
  momentOf,
  nextSlots,
  sixWeeks,
  startIn,
} from './free'
import { type DayChip, type DayItems, type TimedItem } from './items'

const TODAY = '2026-12-23'
const h = (time: string) => Number(time.split(':')[0]) * 60 + Number(time.split(':')[1])
const at = (kind: 'event' | 'task' | 'google', from: string, to: string, patch: object = {}) =>
  ({
    kind,
    key: `${kind}:${from}`,
    title: from,
    start: h(from),
    end: h(to),
    done: false,
    workspaceId: kind === 'google' ? null : 'w1',
    ...patch,
  }) as TimedItem
const day = (timed: TimedItem[], key = TODAY, chips: DayChip[] = []): DayItems => ({ day: key, timed, chips })
const clock = (time: string) => ({ today: TODAY, minutes: h(time) })
const spans = (list: { start: number; end: number }[]) => list.map((s) => [s.start / 60, s.end / 60])

describe('horas livres', () => {
  const busy = day([
    at('event', '9:00', '10:00'),
    at('google', '14:00', '15:00'),
    at('event', '14:30', '16:00'),
    at('task', '18:30', '19:00'),
  ])

  it('são os vãos entre 8h e 22h, sem contar duas vezes o que se sobrepõe', () => {
    expect(spans(gapsOf(busy, clock('6:00'), DEFAULT_WINDOW))).toEqual([
      [8, 9],
      [10, 14],
      [16, 18.5],
      [19, 22],
    ])
    expect(freeMinutes(busy, clock('6:00'), DEFAULT_WINDOW)).toBe(10.5 * 60)
  })

  it('hoje só contam de agora em diante, e o dia que passou não tem nenhuma', () => {
    expect(spans(gapsOf(busy, clock('11:20'), DEFAULT_WINDOW))[0]).toEqual([11 + 1 / 3, 14])
    expect(freeMinutes(busy, clock('22:10'), DEFAULT_WINDOW)).toBe(0)
    expect(gapsOf(day([], '2026-12-22'), clock('11:20'), DEFAULT_WINDOW)).toEqual([])
    expect(freeMinutes(day([], '2026-12-24'), clock('11:20'), DEFAULT_WINDOW)).toBe(14 * 60)
  })

  it('tarefa feita devolve o horário, e folga de menos de quinze minutos não é vão', () => {
    const done = day([at('task', '9:00', '9:30', { done: true })])
    expect(freeMinutes(done, clock('6:00'), DEFAULT_WINDOW)).toBe(14 * 60)
    const tight = day([at('event', '8:00', '10:00'), at('event', '10:10', '22:00')])
    expect(gapsOf(tight, clock('6:00'), DEFAULT_WINDOW)).toEqual([])
  })

  it('o que está fora do horário da pessoa não tira nem dá tempo', () => {
    const early = day([at('event', '6:00', '7:00'), at('event', '21:00', '23:30')])
    expect(spans(gapsOf(early, clock('5:00'), DEFAULT_WINDOW))).toEqual([[8, 21]])
  })
})

describe('horário do dia nas preferências', () => {
  it('sem nada guardado, ou com algo sem sentido, vale das 8h às 22h', () => {
    const odd = [undefined, null, 'x', { start: 600 }, { start: 600, end: 620 }, { start: -60, end: 600 }]
    for (const saved of odd) expect(dayWindowOf(saved)).toEqual(DEFAULT_WINDOW)
    const saved: DayWindow = { start: 6 * 60, end: 24 * 60 }
    expect(dayWindowOf(saved)).toEqual(saved)
  })
})

describe('onde cabe', () => {
  it('sugere meia hora cheia, até dois por dia, em dias seguidos', () => {
    const days = [
      day([at('event', '12:00', '13:00'), at('event', '15:00', '16:00')]),
      day([], '2026-12-24'),
      day([at('event', '8:00', '21:45')], '2026-12-25'),
      day([], '2026-12-26'),
    ]
    const slots = nextSlots(days, clock('11:20'), DEFAULT_WINDOW, 30, 4)
    expect(slots.map((s) => [s.day.slice(8), s.start / 60])).toEqual([
      ['23', 11.5],
      ['23', 13],
      ['24', 8],
      ['26', 8],
    ])
  })

  it('tocar num vão começa na meia hora cheia; num vão curto, no começo dele', () => {
    expect(startIn({ start: h('11:20'), end: h('14:00') })).toBe(h('11:30'))
    expect(startIn({ start: h('11:05'), end: h('11:25') })).toBe(h('11:05'))
  })

  it('só compromisso bate com compromisso', () => {
    const items = [
      at('event', '14:00', '15:00'),
      at('task', '14:30', '15:00'),
      at('google', '15:00', '16:00'),
    ]
    const hits = (from: string, to: string, self?: string) =>
      conflictsOf({ start: h(from), end: h(to) }, items, self).map((i) => i.key)
    expect(hits('14:30', '15:00')).toEqual(['event:14:00'])
    expect(hits('14:30', '15:30')).toEqual(['event:14:00', 'google:15:00'])
    expect(hits('14:30', '15:00', 'event:14:00')).toEqual([])
  })
})

describe('prazos', () => {
  const chip = (kind: 'task' | 'milestone' | 'event', done = false) => ({ kind, done, key: kind }) as DayChip

  it('a tarefa atrasada sai do dia em que venceu; a feita e o marco ficam', () => {
    const chips = [chip('task'), chip('task', true), chip('milestone')]
    expect(deadlinesOf(day([], '2026-12-22', chips), TODAY)).toHaveLength(2)
    expect(deadlinesOf(day([], TODAY, chips), TODAY)).toHaveLength(3)
  })

  it('o losango é só para o que ainda está em aberto', () => {
    expect(hasDeadline(day([], TODAY, [chip('task')]), TODAY)).toBe(true)
    expect(hasDeadline(day([], TODAY, [chip('task', true), chip('event')]), TODAY)).toBe(false)
    expect(hasDeadline(day([], '2026-12-22', [chip('task')]), TODAY)).toBe(false)
  })
})

describe('a faixa de seis semanas', () => {
  const firsts = (focus: string, weekStart = 1) =>
    sixWeeks(TODAY, weekStart, focus).map((week) => week[0]?.slice(5))

  it('vai da semana passada às quatro seguintes', () => {
    const usual = ['12-14', '12-21', '12-28', '01-04', '01-11', '01-18']
    expect(firsts(TODAY)).toEqual(usual)
    expect(firsts('2026-12-14')).toEqual(usual)
    expect(firsts('2027-01-24')).toEqual(usual)
    expect(firsts(TODAY, 0)[0]).toBe('12-13')
  })

  it('acompanha quem vai mais longe, com a semana anterior à vista', () => {
    expect(firsts('2027-03-10').slice(0, 2)).toEqual(['03-01', '03-08'])
    expect(firsts('2026-10-01').slice(0, 2)).toEqual(['09-21', '09-28'])
  })
})

it('diz o que passou, o que é agora e o que vem', () => {
  const item = { start: h('10:00'), end: h('11:00') }
  expect(momentOf(item, TODAY, clock('10:30'))).toBe('now')
  expect(momentOf(item, TODAY, clock('11:00'))).toBe('past')
  expect(momentOf(item, TODAY, clock('9:00'))).toBe('ahead')
  expect(momentOf(item, '2026-12-22', clock('9:00'))).toBe('past')
  expect(momentOf(item, '2026-12-24', clock('12:00'))).toBe('ahead')
})

it('soma as horas por espaço, com o Google à parte e sem as tarefas', () => {
  const week = [
    day([at('event', '9:00', '10:00'), at('task', '11:00', '11:30')]),
    day([at('event', '9:00', '10:30', { workspaceId: 'w2' }), at('google', '20:00', '22:00')], '2026-12-24'),
    day([at('event', '12:00', '13:00')], '2026-12-25'),
  ]
  expect(Object.fromEntries(minutesBySpace(week))).toEqual({ w1: 120, w2: 90, google: 120 })
})
