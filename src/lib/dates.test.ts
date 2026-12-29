import { describe, expect, it } from 'vitest'

import {
  agoText,
  fullDay,
  weekdayName,
  weekdayShort,
  addDays,
  daysBetween,
  formatLongDate,
  greetingFor,
  isoWeek,
  localDateKey,
  localParts,
  localTime,
  relativeDayLabel,
  relativeDayLong,
  zonedToUtc,
} from './dates'

// Sábado, 19 dez 2026, 21:30 em São Paulo (UTC-3) = 00:30 de domingo em UTC.
const saturdayNight = new Date('2026-12-20T00:30:00Z')

describe('datas no fuso do perfil', () => {
  it('usa o dia local, não o UTC', () => {
    expect(localDateKey(saturdayNight, 'America/Sao_Paulo')).toBe('2026-12-19')
    expect(localDateKey(saturdayNight, 'UTC')).toBe('2026-12-20')
    expect(localParts(saturdayNight).weekday).toBe(6)
  })

  it('cumprimenta pela hora local', () => {
    expect(greetingFor(saturdayNight)).toBe('Boa noite')
    expect(greetingFor(new Date('2026-12-19T11:00:00Z'))).toBe('Bom dia')
    expect(greetingFor(new Date('2026-12-19T16:00:00Z'))).toBe('Boa tarde')
    expect(greetingFor(new Date('2026-12-19T06:00:00Z'))).toBe('Boa noite')
  })

  it('escreve a data por extenso em português', () => {
    expect(formatLongDate(saturdayNight)).toBe('Sábado, 19 de dezembro')
  })

  it('calcula a semana ISO', () => {
    expect(isoWeek(saturdayNight)).toBe(51)
    expect(isoWeek(new Date('2027-01-01T12:00:00Z'))).toBe(53)
    expect(isoWeek(new Date('2027-01-04T12:00:00Z'))).toBe(1)
  })
})

describe('dias de calendário', () => {
  it('nomes do dia da semana, curto, inteiro e com a data', () => {
    expect(weekdayName('2026-12-28')).toBe('Segunda')
    expect(weekdayShort('2026-12-26')).toBe('sáb')
    expect(fullDay('2026-12-28')).toBe('Segunda, 28 de dezembro')
  })

  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-19', '2027-01-02')).toBe(14)
  })

  it('converte hora de parede do fuso para UTC', () => {
    expect(zonedToUtc('2026-12-19', '17:00', 'America/Sao_Paulo').toISOString()).toBe(
      '2026-12-19T20:00:00.000Z',
    )
    expect(zonedToUtc('2026-12-19', '09:30', 'Asia/Tokyo').toISOString()).toBe('2026-12-19T00:30:00.000Z')
    // Nova York: horário de verão (UTC−4) em julho, padrão (UTC−5) em dezembro.
    expect(zonedToUtc('2026-07-01', '12:00', 'America/New_York').toISOString()).toBe(
      '2026-07-01T16:00:00.000Z',
    )
    expect(zonedToUtc('2026-12-01', '12:00', 'America/New_York').toISOString()).toBe(
      '2026-12-01T17:00:00.000Z',
    )
    expect(localTime(new Date('2026-12-19T20:00:00Z'))).toBe('17:00')
  })

  it('escreve há quanto tempo foi', () => {
    expect([0, 1, 12, 59, 60, 364, 365, 800].map(agoText)).toEqual([
      'hoje',
      'ontem',
      'há 12 dias',
      'há 59 dias',
      'há 2 meses',
      'há 12 meses',
      'há 1 ano',
      'há 2 anos',
    ])
  })

  it('escreve dias relativos a hoje', () => {
    const today = '2026-12-19'
    expect(relativeDayLabel('2026-12-18', today)).toBe('Ontem')
    expect(relativeDayLabel('2026-12-19', today)).toBe('Hoje')
    expect(relativeDayLabel('2026-12-20', today)).toBe('Amanhã')
    expect(relativeDayLabel('2026-12-21', today)).toBe('Seg, 21')
    expect(relativeDayLabel('2026-12-28', today)).toBe('28 dez')
    expect(relativeDayLabel('2027-01-04', today)).toBe('4 jan 2027')
    expect(relativeDayLong('2026-12-18', today)).toBe('Ontem, 18 dez')
    expect(relativeDayLong('2026-12-21', today)).toBe('Segunda, 21 dez')
  })
})
