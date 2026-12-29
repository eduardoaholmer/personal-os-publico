// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { type RawCalendar, type RawGoogleEvent } from './google.ts'
import {
  calendarName,
  eventToGoogle,
  googleRecurrence,
  googleEventId,
  isMirrored,
  pickTarget,
  slimEvent,
  taskToGoogle,
  writable,
} from './mapping.ts'

const cal = (patch: Partial<RawCalendar>): RawCalendar => ({
  id: 'x',
  summary: 'X',
  accessRole: 'owner',
  ...patch,
})

describe('escolha da agenda', () => {
  it('prefere a agenda Família quando dá para escrever nela', () => {
    expect(
      pickTarget([
        cal({ id: 'ana@gmail.test', summary: 'ana@gmail.test', primary: true }),
        cal({ id: 'fam@group.calendar.google.com', summary: 'Família', accessRole: 'writer' }),
      ]),
    ).toBe('fam@group.calendar.google.com')
  })

  it('aceita o nome sem acento e com outro caso; ignora a que é só leitura', () => {
    expect(pickTarget([cal({ id: 'p', primary: true }), cal({ id: 'f', summary: ' FAMILIA ' })])).toBe('f')
    expect(
      pickTarget([
        cal({ id: 'p', primary: true }),
        cal({ id: 'f', summary: 'Família', accessRole: 'reader' }),
      ]),
    ).toBe('p')
  })

  it('sem Família, usa a principal; sem principal, "primary"', () => {
    expect(pickTarget([cal({ id: 'p', primary: true }), cal({ id: 'w', summary: 'Trabalho' })])).toBe('p')
    expect(pickTarget([])).toBe('primary')
  })

  it('nome e permissão de escrita', () => {
    expect(calendarName(cal({ summary: 'Família', summaryOverride: 'Casa' }))).toBe('Casa')
    expect(writable(cal({ accessRole: 'writer' }))).toBe(true)
    expect(writable(cal({ accessRole: 'freeBusyReader' }))).toBe(false)
  })
})

const family = cal({ id: 'fam', summary: 'Família', backgroundColor: '#9fe1e7' })

describe('eventos do Google para o app', () => {
  it('evento com hora vira instantes UTC, com a cor da agenda', () => {
    const raw: RawGoogleEvent = {
      id: 'ev1',
      status: 'confirmed',
      summary: 'Consulta',
      location: 'Clínica',
      htmlLink: 'https://www.google.com/calendar/event?eid=abc',
      start: { dateTime: '2026-12-21T15:00:00-03:00' },
      end: { dateTime: '2026-12-21T16:00:00-03:00' },
    }
    expect(slimEvent(raw, family)).toEqual({
      id: 'ev1',
      calendarId: 'fam',
      title: 'Consulta',
      allDay: false,
      start: '2026-12-21T18:00:00.000Z',
      end: '2026-12-21T19:00:00.000Z',
      location: 'Clínica',
      color: '#9fe1e7',
      htmlLink: 'https://www.google.com/calendar/event?eid=abc',
    })
  })

  it('dia inteiro tem o fim inclusivo; sem título vira "Sem título"', () => {
    const raw: RawGoogleEvent = { id: 'ev2', start: { date: '2026-12-24' }, end: { date: '2026-12-26' } }
    expect(slimEvent(raw, family)).toMatchObject({
      allDay: true,
      start: '2026-12-24',
      end: '2026-12-25',
      title: 'Sem título',
    })
  })

  it('cancelado ou sem datas não entra', () => {
    expect(
      slimEvent(
        { id: 'x', status: 'cancelled', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } },
        family,
      ),
    ).toBeNull()
    expect(slimEvent({ id: 'y' }, family)).toBeNull()
  })

  it('reconhece o que o próprio app criou', () => {
    const ours = { extendedProperties: { private: { personalOsId: 't1' } } }
    expect(isMirrored({ id: 'post1', ...ours })).toBe(true)
    expect(isMirrored({ id: 'post1_20261229T170000Z', recurringEventId: 'post1', ...ours })).toBe(true)
    // "Este e os próximos" no Google: outra série, com as mesmas propriedades.
    expect(isMirrored({ id: 'post1_R20261229T170000', ...ours })).toBe(false)
    expect(isMirrored({ id: 'b' })).toBe(false)
  })
})

const APP_URL = 'https://app.exemplo.test'
const TZ = 'America/Sao_Paulo'
const TASK_ID = '0b9c7f1e-2a4d-4c3b-9e8f-1a2b3c4d5e6f'

describe('app para o Google', () => {
  it('id do evento é fixo por item e aceito pelo Google', () => {
    expect(googleEventId(TASK_ID)).toBe('pos0b9c7f1e2a4d4c3b9e8f1a2b3c4d5e6f')
    expect(googleEventId(TASK_ID)).toMatch(/^[a-v0-9]{5,1024}$/)
  })

  it('tarefa com horário vira 30 minutos, com link de volta', () => {
    expect(
      taskToGoogle(
        {
          id: TASK_ID,
          title: 'Ligar para o banco',
          due_at: '2026-12-21T12:30:00+00:00',
          has_time: true,
          completed_at: null,
        },
        TZ,
        APP_URL,
      ),
    ).toEqual({
      id: 'pos0b9c7f1e2a4d4c3b9e8f1a2b3c4d5e6f',
      summary: 'Ligar para o banco',
      description: `Tarefa no Personal OS: ${APP_URL}/tarefas?tarefa=${TASK_ID}`,
      start: { dateTime: '2026-12-21T12:30:00.000Z', timeZone: TZ, date: null },
      end: { dateTime: '2026-12-21T13:00:00.000Z', timeZone: TZ, date: null },
      status: 'confirmed',
      extendedProperties: { private: { personalOsId: TASK_ID, personalOsType: 'task' } },
    })
  })

  it('tarefa concluída ganha "✓ " no título', () => {
    const body = taskToGoogle(
      {
        id: TASK_ID,
        title: 'Pagar',
        due_at: '2026-12-21T12:30:00Z',
        has_time: true,
        completed_at: '2026-12-21T13:00:00Z',
      },
      TZ,
      APP_URL,
    )
    expect(body.summary).toBe('✓ Pagar')
  })

  it('evento de dia inteiro usa o fim exclusivo do Google e limpa a hora', () => {
    const body = eventToGoogle(
      {
        id: TASK_ID,
        title: 'Viagem',
        all_day: true,
        starts_at: null,
        ends_at: null,
        starts_on: '2026-12-24',
        ends_on: '2026-12-26',
        location: '',
        notes: '',
      },
      TZ,
      APP_URL,
    )
    expect(body.start).toEqual({ date: '2026-12-24', dateTime: null })
    expect(body.end).toEqual({ date: '2026-12-27', dateTime: null })
    expect(body.location).toBe('')
    expect(body.description).toBe(`Evento no Personal OS: ${APP_URL}/agenda?evento=${TASK_ID}`)
    expect(body.extendedProperties.private).toEqual({ personalOsId: TASK_ID, personalOsType: 'event' })
  })

  it('evento com hora leva local e notas', () => {
    const body = eventToGoogle(
      {
        id: TASK_ID,
        title: 'Dentista',
        all_day: false,
        starts_at: '2026-12-21T13:00:00+00:00',
        ends_at: '2026-12-21T14:00:00+00:00',
        starts_on: null,
        ends_on: null,
        location: 'Clínica',
        notes: 'Levar exames',
      },
      TZ,
      APP_URL,
    )
    expect(body.start).toEqual({ dateTime: '2026-12-21T13:00:00.000Z', timeZone: TZ, date: null })
    expect(body.location).toBe('Clínica')
    expect(body.description).toBe(
      `Levar exames\n\nEvento no Personal OS: ${APP_URL}/agenda?evento=${TASK_ID}`,
    )
  })
})

describe('série no Google', () => {
  const weekly = {
    id: TASK_ID,
    title: 'Inglês',
    all_day: false,
    // 19h em São Paulo, terça.
    starts_at: '2026-12-22T22:00:00+00:00',
    ends_at: '2026-12-22T23:00:00+00:00',
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    recurrence: 'FREQ=WEEKLY;BYDAY=TU',
  }
  const allDay = { ...weekly, all_day: true, starts_at: null, ends_at: null }

  it('vai como uma regra só, com fim e dias pulados', () => {
    expect(eventToGoogle(weekly, TZ, APP_URL).recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU'])
    expect(
      googleRecurrence(
        { ...weekly, recurrence_until: '2027-03-30', recurrence_skip: ['2026-12-29', '2027-01-05'] },
        TZ,
      ),
    ).toEqual([
      // 30 de março, 23:59:59 em São Paulo.
      'RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270331T025959Z',
      'EXDATE;TZID=America/Sao_Paulo:20261229T190000,20270105T190000',
    ])
  })

  it('dia inteiro usa datas, sem hora', () => {
    expect(
      googleRecurrence(
        {
          ...allDay,
          starts_on: '2026-12-22',
          ends_on: '2026-12-22',
          recurrence_until: '2027-03-30',
          recurrence_skip: ['2026-12-29'],
        },
        TZ,
      ),
    ).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270330', 'EXDATE;VALUE=DATE:20261229'])
  })

  it('dia 31 vira o último dia dos meses curtos, como no app', () => {
    const monthly = { ...allDay, starts_on: '2026-12-31', ends_on: '2026-12-31' }
    expect(googleRecurrence({ ...monthly, recurrence: 'FREQ=MONTHLY;BYMONTHDAY=31' }, TZ)).toEqual([
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
    ])
    expect(googleRecurrence({ ...monthly, recurrence: 'FREQ=MONTHLY;BYMONTHDAY=18' }, TZ)).toEqual([
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=18',
    ])
    expect(googleRecurrence({ ...monthly, starts_on: '2028-02-29', recurrence: 'FREQ=YEARLY' }, TZ)).toEqual([
      'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1',
    ])
  })

  it('sem repetição manda null, que limpa a série no Google', () => {
    expect(eventToGoogle({ ...weekly, recurrence: null }, TZ, APP_URL).recurrence).toBeNull()
  })
})
