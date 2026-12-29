import { describe, expect, it } from 'vitest'

import { addDays } from './dates'
import {
  describeRule,
  formatRule,
  nextOccurrence,
  occursOn,
  parseRule,
  recurrencePresets,
  shiftRule,
} from './recurrence'

describe('recorrência', () => {
  it('lê e escreve a regra', () => {
    expect(parseRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR')).toEqual({
      freq: 'WEEKLY',
      interval: 2,
      byDay: [1, 5],
    })
    expect(formatRule({ freq: 'MONTHLY', interval: 1, byMonthDay: 18 })).toBe('FREQ=MONTHLY;BYMONTHDAY=18')
    expect(parseRule('FREQ=HOURLY')).toBeNull()
    expect(parseRule('FREQ=DAILY;INTERVAL=0')).toBeNull()
  })

  it('diária e a cada n dias', () => {
    expect(nextOccurrence('FREQ=DAILY', '2026-12-19')).toBe('2026-12-20')
    expect(nextOccurrence('FREQ=DAILY;INTERVAL=3', '2026-12-30')).toBe('2027-01-02')
  })

  it('semanal no mesmo dia e em dias escolhidos', () => {
    expect(nextOccurrence('FREQ=WEEKLY;BYDAY=SA', '2026-12-19')).toBe('2026-12-26')
    expect(nextOccurrence('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', '2026-12-18')).toBe('2026-12-21')
    expect(nextOccurrence('FREQ=WEEKLY;BYDAY=MO,TH', '2026-12-21')).toBe('2026-12-24')
    expect(nextOccurrence('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', '2026-12-21')).toBe('2027-01-04')
  })

  it('mensal no dia pedido, com fim de mês curto', () => {
    expect(nextOccurrence('FREQ=MONTHLY;BYMONTHDAY=18', '2026-12-18')).toBe('2027-01-18')
    expect(nextOccurrence('FREQ=MONTHLY;BYMONTHDAY=31', '2027-01-31')).toBe('2027-02-28')
    expect(nextOccurrence('FREQ=MONTHLY;BYMONTHDAY=31', '2027-02-28')).toBe('2027-03-31')
    expect(nextOccurrence('FREQ=MONTHLY', '2026-12-05')).toBe('2027-01-05')
  })

  it('anual, inclusive 29 de fevereiro', () => {
    expect(nextOccurrence('FREQ=YEARLY', '2026-12-19')).toBe('2027-12-19')
    expect(nextOccurrence('FREQ=YEARLY', '2028-02-29')).toBe('2029-02-28')
  })

  it('atrasada pula as ocorrências que já passaram', () => {
    // Fatura de outubro concluída em 19 dez: a próxima é 18 jan, não 18 nov.
    expect(nextOccurrence('FREQ=MONTHLY;BYMONTHDAY=18', '2026-10-18', '2026-12-19')).toBe('2027-01-18')
    expect(nextOccurrence('FREQ=DAILY', '2026-12-10', '2026-12-19')).toBe('2026-12-19')
  })

  it('descreve a regra em português', () => {
    expect(describeRule(null)).toBe('Não se repete')
    expect(describeRule('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')).toBe('Dias úteis')
    expect(describeRule('FREQ=MONTHLY;BYMONTHDAY=18')).toBe('Todo mês, dia 18')
    expect(describeRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO')).toBe('A cada 2 semanas, segunda')
    expect(recurrencePresets('2026-12-19').map((p) => p.label)).toEqual([
      'Todo dia',
      'Dias úteis',
      'Toda semana, sábado',
      'Todo mês, dia 19',
      'Todo ano',
    ])
  })
})

describe('ocorrências de uma série', () => {
  // Os mesmos casos de supabase/tests/database/recorrentes.test.sql.
  const days = (rule: string, start: string, to: string) => {
    const found: string[] = []
    for (let day = start; day <= to; day = addDays(day, 1))
      if (occursOn(rule, start, day)) found.push(day.slice(5))
    return found.join(' ')
  }

  it('por dia e por semana', () => {
    expect(days('FREQ=DAILY;INTERVAL=3', '2026-12-21', '2026-12-31')).toBe('12-21 12-24 12-27 12-30')
    expect(days('FREQ=WEEKLY;BYDAY=MO,WE', '2026-12-21', '2026-12-31')).toBe('12-21 12-23 12-28 12-30')
    expect(days('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', '2026-12-21', '2027-01-20')).toBe('12-21 01-04 01-18')
    expect(days('FREQ=WEEKLY', '2026-12-22', '2027-01-05')).toBe('12-22 12-29 01-05')
  })

  it('por mês e por ano: dia que não existe vira o último do mês', () => {
    expect(days('FREQ=MONTHLY;BYMONTHDAY=31', '2026-12-31', '2027-04-30')).toBe(
      '12-31 01-31 02-28 03-31 04-30',
    )
    expect(days('FREQ=YEARLY', '2028-02-29', '2030-03-05')).toBe('02-29 02-28 02-28')
  })

  it('o primeiro dia vale mesmo fora da regra; antes dele, nada', () => {
    expect(days('FREQ=WEEKLY;BYDAY=FR', '2026-12-21', '2026-12-26')).toBe('12-21 12-25')
    expect(occursOn('FREQ=DAILY', '2026-12-21', '2026-12-20')).toBe(false)
  })

  it('a regra acompanha a mudança de dia', () => {
    expect(shiftRule('FREQ=WEEKLY;BYDAY=TU', '2026-12-22', '2026-12-23')).toBe('FREQ=WEEKLY;BYDAY=WE')
    expect(shiftRule('FREQ=MONTHLY;BYMONTHDAY=22', '2026-12-22', '2026-12-23')).toBe(
      'FREQ=MONTHLY;BYMONTHDAY=23',
    )
    const weekdays = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
    expect(shiftRule(weekdays, '2026-12-22', '2026-12-23')).toBe(weekdays)
  })
})
