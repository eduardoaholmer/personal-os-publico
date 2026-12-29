import { describe, expect, it } from 'vitest'

import {
  changedFields,
  draftFrom,
  fieldsOf,
  savable,
  validate,
  withDuration,
  withEnd,
  withStart,
} from './draft'
import { type CalendarEvent } from './types'

const TZ = 'America/Sao_Paulo'
const saved = {
  id: 'e1',
  workspace_id: 'w1',
  title: 'Dentista',
  all_day: false,
  starts_at: '2026-12-21T13:00:00+00:00',
  ends_at: '2026-12-21T14:00:00+00:00',
  starts_on: null,
  ends_on: null,
  location: '',
  notes: '',
} as CalendarEvent

describe('rascunho do evento', () => {
  it('evento novo começa no horário clicado, com uma hora de duração', () => {
    expect(draftFrom(undefined, { day: '2026-12-22', minutes: 14 * 60 }, TZ, 'w1')).toMatchObject({
      day: '2026-12-22',
      start: '14:00',
      end: '15:00',
      allDay: false,
      workspaceId: 'w1',
    })
    expect(draftFrom(undefined, { day: '2026-12-22' }, TZ, 'w1')).toMatchObject({
      start: '09:00',
      end: '10:00',
    })
  })

  it('o bloco de estudo já vem com nome, curso, espaço e duração', () => {
    const initial = {
      day: '2026-12-22',
      minutes: 19 * 60,
      duration: 90,
      title: 'Estudar Inglês',
      courseId: 'c1',
      workspaceId: 'w2',
    }
    const draft = draftFrom(undefined, initial, TZ, 'w1')
    expect(draft).toMatchObject({ start: '19:00', end: '20:30', workspaceId: 'w2' })
    expect(fieldsOf(draft, TZ)).toMatchObject({ title: 'Estudar Inglês', course_id: 'c1' })
  })

  it('edição mostra a hora local', () => {
    expect(draftFrom(saved, { day: '2026-12-21' }, TZ, 'w2')).toMatchObject({
      title: 'Dentista',
      day: '2026-12-21',
      start: '10:00',
      end: '11:00',
      workspaceId: 'w1',
    })
  })

  it('converte para UTC e limpa o par que não vale', () => {
    const draft = draftFrom(undefined, { day: '2026-12-21', minutes: 18 * 60 }, TZ, 'w1')
    expect(fieldsOf({ ...draft, title: ' Academia ' }, TZ)).toEqual({
      title: 'Academia',
      workspace_id: 'w1',
      all_day: false,
      starts_at: '2026-12-21T21:00:00.000Z',
      ends_at: '2026-12-21T22:00:00.000Z',
      starts_on: null,
      ends_on: null,
      location: '',
      notes: '',
      remind_before: null,
      remind_before_2: null,
      recurrence: null,
      recurrence_until: null,
      course_id: null,
    })
    expect(fieldsOf({ ...draft, title: 'Feriado', allDay: true }, TZ)).toMatchObject({
      all_day: true,
      starts_on: '2026-12-21',
      ends_on: '2026-12-21',
      starts_at: null,
      ends_at: null,
    })
  })

  it('manda só o que mudou; o mesmo instante em outro formato não conta', () => {
    const fields = fieldsOf({ ...draftFrom(saved, { day: '2026-12-21' }, TZ, 'w1'), location: 'Sala 3' }, TZ)
    expect(changedFields(saved, fields)).toEqual({ location: 'Sala 3' })
  })

  it('pede nome, dia e fim depois do começo', () => {
    const draft = draftFrom(undefined, { day: '2026-12-21' }, TZ, 'w1')
    expect(validate({ ...draft, title: '  ', day: '', start: '10:00', end: '09:00' })).toEqual({
      title: 'Dê um nome ao evento',
      day: 'Escolha o dia',
      end: 'O fim precisa ser depois do começo',
    })
    expect(validate({ ...draft, title: 'Ok', allDay: true, end: '08:00' })).toEqual({})
  })
})

describe('mudar o horário no cartão', () => {
  const draft = draftFrom(saved, { day: '2026-12-21' }, TZ, 'w1')

  it('mudar o começo leva o fim junto; mudar o fim muda a duração', () => {
    expect(withStart(draft, '15:30')).toMatchObject({ start: '15:30', end: '16:30' })
    expect(withEnd(draft, '12:15')).toMatchObject({ start: '10:00', end: '12:15', span: 0 })
    expect(withDuration(draft, 90)).toMatchObject({ start: '10:00', end: '11:30' })
  })

  it('não passa da meia-noite, a não ser que já passasse', () => {
    expect(withStart(draft, '23:30')).toMatchObject({ end: '23:59', span: 0 })
    const party = { ...saved, starts_at: '2026-12-22T00:00:00Z', ends_at: '2026-12-22T05:00:00Z' }
    const late = draftFrom(party, { day: '2026-12-21' }, TZ, 'w1')
    expect(late).toMatchObject({ day: '2026-12-21', start: '21:00', end: '02:00', span: 1 })
    expect(validate(late)).toEqual({})
    expect(withStart(late, '22:00')).toMatchObject({ end: '03:00', span: 1 })
    expect(withEnd(late, '23:00')).toMatchObject({ end: '23:00', span: 0 })
  })

  it('a viagem de três dias continua com três dias noutra data', () => {
    const trip = { ...saved, all_day: true, starts_at: null, ends_at: null }
    const draft = draftFrom(
      { ...trip, starts_on: '2026-12-21', ends_on: '2026-12-23' },
      { day: '2026-12-21' },
      TZ,
      'w1',
    )
    expect(fieldsOf({ ...draft, day: '2026-12-28' }, TZ)).toMatchObject({
      starts_on: '2026-12-28',
      ends_on: '2026-12-30',
    })
  })
})

describe('guardar sozinho', () => {
  const draft = draftFrom(saved, { day: '2026-12-21' }, TZ, 'w1')

  it('guarda o que está certo e segura o que ainda está pela metade', () => {
    expect(savable(saved, { ...draft, title: 'Médico', start: '' }, TZ)).toEqual({ title: 'Médico' })
    expect(savable(saved, { ...draft, title: ' ', location: 'Sala 3' }, TZ)).toEqual({ location: 'Sala 3' })
    expect(savable(saved, { ...draft, end: '09:00' }, TZ)).toEqual({})
    expect(savable(saved, { ...draft, end: '11:30' }, TZ)).toEqual({ ends_at: '2026-12-21T14:30:00.000Z' })
  })

  it('quem não mexeu no horário não o regrava', () => {
    const exact = { ...saved, starts_at: '2026-12-21T13:00:20Z', ends_at: '2026-12-21T14:00:20Z' }
    expect(savable(exact, { ...draft, location: 'Sala 3' }, TZ)).toEqual({ location: 'Sala 3' })
  })
})
