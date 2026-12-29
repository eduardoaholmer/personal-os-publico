import { describe, expect, it } from 'vitest'

import { DEFAULT_WINDOW } from './free'
import { type DayItems, type TimedItem } from './items'
import { busyText, dayName, freeText, ledText, onDay, phraseOf, weekLabel, weekTitle } from './words'

const TODAY = '2026-12-23'
const item = (title: string, start: number, end: number, patch: object = {}) =>
  ({ kind: 'event', key: title, title, start, end, done: false, workspaceId: 'w1', ...patch }) as TimedItem
const day = (key: string, timed: TimedItem[] = []): DayItems => ({ day: key, timed, chips: [] })
const say = (d: DayItems, minutes: number, more: { tomorrow?: DayItems; empty?: boolean } = {}) => {
  const { led, title, note } = phraseOf({
    day: d,
    clock: { today: TODAY, minutes },
    window: DEFAULT_WINDOW,
    empty: false,
    ...more,
  })
  return [led, title, note]
}

describe('o cartão das horas livres', () => {
  const today = day(TODAY, [
    item('Revisar o site', 570, 630),
    item('Visita do pintor', 840, 900),
    item('Ligar para o dentista', 1110, 1140, { kind: 'task' }),
  ])

  it('hoje, diz o que vem ou o que está acontecendo', () => {
    expect(say(today, 680)).toEqual(['9h10', 'livres hoje, até as 22h', 'Visita do pintor em 2h40.'])
    expect(say(today, 860)).toEqual([
      '6h30',
      'livres hoje, até as 22h',
      'Agora: Visita do pintor, até 15:00.',
    ])
    expect(say(today, 1120)[2]).toBe('Agora: Ligar para o dentista.')
  })

  it('no fim do dia, fala de amanhã', () => {
    const tomorrow = day('2026-12-24', [item('Reunião', 600, 660)])
    expect(say(today, 1330, { tomorrow })).toEqual(['0h', 'livres. O dia fechou', 'Amanhã começa às 10:00.'])
    expect(say(today, 1200)[2]).toBe('Nada mais marcado hoje.')
    expect(say(day(TODAY), 1200, { empty: true })[2]).toBe('Nada marcado ainda.')
  })

  it('nos outros dias, conta os compromissos', () => {
    const busy = [item('A', 540, 600), item('B', 720, 780)]
    expect(say(day('2026-12-24', busy), 680)).toEqual([
      '12h',
      'livres amanhã',
      '2 compromissos. Começa às 9:00.',
    ])
    expect(say(day('2026-12-26'), 680)).toEqual(['14h', 'livres no sábado, 26', 'Nada com hora marcada.'])
    expect(say(day('2026-12-21', [item('A', 540, 600)]), 680)).toEqual([
      '1h',
      'marcada na segunda, 21',
      '1 compromisso',
    ])
    const call = item('Ligar', 600, 630, { kind: 'task' })
    expect(say(day('2026-12-25', [call]), 680)[2]).toBe('1 tarefa com hora. Começa às 10:00.')
  })
})

it('escreve tempos no singular e no plural', () => {
  expect([15, 60, 160].map(freeText)).toEqual(['15 min livres', '1h livre', '2h40 livres'])
  expect([45, 60, 105].map(busyText)).toEqual(['45 min marcados', '1h marcada', '1h45 marcadas'])
  expect([0, 45, 60, 460].map(ledText)).toEqual(['0h', '0h45', '1h', '7h40'])
})

it('nomeia os dias, com o mês quando muda', () => {
  expect(dayName('2026-12-22', TODAY)).toBe('ontem')
  expect(dayName('2026-12-28', TODAY)).toBe('segunda, 28')
  expect(dayName('2027-01-04', TODAY)).toBe('segunda, 4 jan')
  expect(dayName('2027-08-02', TODAY)).toBe('segunda, 2 ago 2027')
  expect(onDay('2026-12-27', TODAY)).toBe('no domingo, 27')
  expect(onDay('2026-12-24', TODAY)).toBe('amanhã')
})

it('dá nome à semana', () => {
  expect(weekTitle('2026-12-21', '2026-12-27', TODAY)).toEqual(['21 a 27', 'dezembro'])
  expect(weekTitle('2026-12-28', '2027-01-03', TODAY)).toEqual(['28 dez a 3 jan', '2027'])
  expect(weekTitle('2027-01-04', '2027-01-10', TODAY)).toEqual(['4 a 10', 'janeiro 2027'])
  const week = (first: number) =>
    Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 11, first + i)).toISOString().slice(0, 10))
  expect([14, 21, 28, 35].map((first) => weekLabel(week(first), TODAY))).toEqual([
    '14 a 20 dez',
    'esta semana',
    'próxima',
    '4 a 10 jan',
  ])
})
