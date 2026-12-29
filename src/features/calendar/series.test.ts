import { describe, expect, it } from 'vitest'

import { newEventRow } from './api'
import { itemsForDay, type Sources } from './items'
import {
  changeSeries,
  dayToOpen,
  fieldsFrom,
  nextDayOf,
  occurrenceOn,
  occurrencesTouching,
  removeFromSeries,
} from './series'

const TZ = 'America/Sao_Paulo'
/** Toda terça, 19h às 20h, desde 1º de dezembro. */
const weekly = newEventRow({
  id: 's1',
  workspace_id: 'w1',
  title: 'Inglês',
  all_day: false,
  starts_at: '2026-12-01T22:00:00Z',
  ends_at: '2026-12-01T23:00:00Z',
  recurrence: 'FREQ=WEEKLY;BYDAY=TU',
})
const sources: Sources = {
  timeZone: TZ,
  events: [weekly],
  tasks: [],
  milestones: [],
  projects: [],
  google: [],
  inScope: () => true,
  showGoogle: false,
}

describe('ocorrências no calendário', () => {
  it('aparece nas terças, com a data do dia', () => {
    const [item] = itemsForDay('2026-12-22', sources).timed
    expect(item).toMatchObject({ key: 'event:s1:2026-12-22', occurrence: '2026-12-22', start: 19 * 60 })
    expect(itemsForDay('2026-12-23', sources).timed).toEqual([])
    expect(itemsForDay('2026-11-24', sources).timed).toEqual([])
  })

  it('respeita dias pulados e o fim', () => {
    const cut = { ...weekly, recurrence_skip: ['2026-12-22'], recurrence_until: '2026-12-29' }
    const on = (day: string) => itemsForDay(day, { ...sources, events: [cut] }).timed.length
    expect([on('2026-12-15'), on('2026-12-22'), on('2026-12-29'), on('2027-01-05')]).toEqual([1, 0, 1, 0])
  })

  it('mantém a hora de parede quando o fuso muda de horário', () => {
    const ny = { ...weekly, starts_at: '2026-10-28T00:00:00Z', ends_at: '2026-10-28T01:00:00Z' }
    // 20h em Nova York: UTC-4 em outubro, UTC-5 em novembro.
    expect(occurrenceOn(ny, '2026-11-10', 'America/New_York').starts_at).toBe('2026-11-11T01:00:00.000Z')
  })

  it('evento de vários dias aparece em cada um deles', () => {
    const trip = newEventRow({
      id: 's2',
      workspace_id: 'w1',
      title: 'Plantão',
      all_day: true,
      starts_on: '2026-12-04',
      ends_on: '2026-12-06',
      recurrence: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR',
    })
    expect(occurrencesTouching(trip, '2026-12-20', TZ).map((o) => o.day)).toEqual(['2026-12-18'])
    expect(itemsForDay('2026-12-21', { ...sources, events: [trip] }).chips).toEqual([])
  })

  it('acha a próxima e a que o link pede', () => {
    expect(nextDayOf(weekly, '2026-12-23', TZ)).toBe('2026-12-29')
    expect(nextDayOf({ ...weekly, recurrence_until: '2026-12-22' }, '2026-12-23', TZ)).toBeNull()
    expect(dayToOpen(weekly, [null, '2027-01-05'], '2026-12-23', TZ)).toBe('2027-01-05')
    expect(dayToOpen(weekly, ['2027-01-06'], '2026-12-23', TZ)).toBe('2026-12-29')
  })
})

describe('mudar uma série', () => {
  const day = '2026-12-22'
  const fields = (patch = {}) => ({ ...fieldsFrom(occurrenceOn(weekly, day, TZ)), ...patch })

  it('só este: sai da série e vira evento avulso', () => {
    const change = changeSeries(weekly, day, 'this', fields({ title: 'Prova' }), 'n1', TZ)
    expect(change.patch).toEqual({ recurrence_skip: [day] })
    expect(change.undo).toEqual({ recurrence_skip: [] })
    expect(change.create).toMatchObject({
      id: 'n1',
      title: 'Prova',
      recurrence: null,
      starts_at: '2026-12-22T22:00:00.000Z',
    })
  })

  it('este e os próximos: encerra na véspera e começa outra', () => {
    const series = { ...weekly, recurrence_skip: ['2026-12-08', '2026-12-29'] }
    const change = changeSeries(
      series,
      day,
      'next',
      fields({
        starts_at: '2026-12-23T22:00:00Z',
        ends_at: '2026-12-23T23:00:00Z',
        recurrence: 'FREQ=WEEKLY;BYDAY=WE',
      }),
      'n1',
      TZ,
    )
    expect(change.patch).toEqual({ recurrence_until: '2026-12-21' })
    // O dia pulado à frente anda junto, de terça para quarta.
    expect(change.create).toMatchObject({
      recurrence: 'FREQ=WEEKLY;BYDAY=WE',
      recurrence_skip: ['2026-12-30'],
    })
  })

  it('na primeira ocorrência, "os próximos" é a série inteira: só os campos mudados', () => {
    const change = changeSeries(
      weekly,
      '2026-12-01',
      'next',
      { ...fieldsFrom(weekly), title: 'Francês' },
      'n1',
      TZ,
    )
    expect(change).toEqual({ patch: { title: 'Francês' }, undo: { title: 'Inglês' } })
  })

  it('apagar: um dia, daqui para a frente ou tudo', () => {
    expect(removeFromSeries(weekly, day, 'this', TZ).patch).toEqual({ recurrence_skip: [day] })
    expect(removeFromSeries(weekly, day, 'next', TZ).patch).toEqual({ recurrence_until: '2026-12-21' })
    expect(removeFromSeries(weekly, '2026-12-01', 'next', TZ).patch).toHaveProperty('deleted_at')
  })
})
