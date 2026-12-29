import { expect, it } from 'vitest'

import { describeFrequency, formatFrequency, parseFrequency, scheduledOn } from './frequency'

it('lê e grava os três tipos', () => {
  for (const text of ['daily', 'days:135', 'week:3']) expect(formatFrequency(parseFrequency(text))).toBe(text)
  expect(formatFrequency({ kind: 'days', days: [5, 1, 1, 3] })).toBe('days:135')
  expect(formatFrequency({ kind: 'days', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('daily')
})

it('descreve em português, com segunda primeiro', () => {
  expect(describeFrequency('daily')).toBe('Todo dia')
  expect(describeFrequency('days:135')).toBe('Seg, qua e sex')
  expect(describeFrequency('days:06')).toBe('Sáb e dom')
  expect(describeFrequency('days:2')).toBe('Toda terça')
  expect(describeFrequency('days:6')).toBe('Todo sábado')
  expect(describeFrequency('days:12345')).toBe('De segunda a sexta')
  expect(describeFrequency('week:1')).toBe('1 vez por semana')
  expect(describeFrequency('week:3')).toBe('3 vezes por semana')
})

it('por semana aceita qualquer dia', () => {
  const monday = '2026-12-21'
  expect(scheduledOn(parseFrequency('days:1'), monday)).toBe(true)
  expect(scheduledOn(parseFrequency('days:2'), monday)).toBe(false)
  expect(scheduledOn(parseFrequency('week:2'), monday)).toBe(true)
})
