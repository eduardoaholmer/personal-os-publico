// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { type RawGoogleEvent } from './google.ts'
import { type EventSource, eventToGoogle, googleEventId, type TaskSource, taskToGoogle } from './mapping.ts'
import { appRepeat, exceptionsOf, firstMirror, type Mirror, notesFrom, reconcile } from './reconcile.ts'

const TZ = 'America/Sao_Paulo'
const APP_URL = 'https://app.exemplo.test'
const ID = '0b9c7f1e-2a4d-4c3b-9e8f-1a2b3c4d5e6f'
const NOW = Date.parse('2026-12-21T12:00:00Z')

const event: EventSource = {
  id: ID,
  title: 'Reunião',
  all_day: false,
  starts_at: '2026-12-22T17:00:00+00:00',
  ends_at: '2026-12-22T18:00:00+00:00',
  starts_on: null,
  ends_on: null,
  location: 'Sala 1',
  notes: 'Levar o contrato',
  recurrence: null,
  recurrence_until: null,
  recurrence_skip: [],
}
const series: EventSource = { ...event, recurrence: 'FREQ=WEEKLY;BYDAY=TU' }
const task: TaskSource = {
  id: ID,
  title: 'Ligar',
  due_at: '2026-12-22T17:00:00+00:00',
  has_time: true,
  completed_at: null,
}

/** O evento como o Google devolve depois do envio. */
function onGoogle(source: EventSource | TaskSource): RawGoogleEvent {
  const body = 'due_at' in source ? taskToGoogle(source, TZ, APP_URL) : eventToGoogle(source, TZ, APP_URL)
  return { ...body, id: googleEventId(source.id), recurrence: body.recurrence ?? undefined, updated: 'u1' }
}

/** Os dois lados combinavam em `before`; depois, o app virou `now` e o Google recebeu `there`. */
function plan(
  before: EventSource | TaskSource,
  now: Partial<EventSource & TaskSource>,
  there: Partial<RawGoogleEvent>,
  extra: Partial<Parameters<typeof reconcile>[0]> = {},
) {
  const type = 'due_at' in before ? 'task' : 'event'
  const google = onGoogle(before)
  const after = { ...google, updated: 'u2', ...there }
  const result = reconcile({
    type,
    source: { ...before, ...now },
    mirror: firstMirror(type, before as unknown as Record<string, unknown>, google, TZ),
    event: after,
    previous: null,
    detached: [],
    exceptions: { cancelled: [], moved: [] },
    timeZone: TZ,
    appUrl: APP_URL,
    now: NOW,
    ...extra,
  })
  return { ...result, after }
}

describe('quem mudou o quê', () => {
  it('nada mudou: nada a gravar em nenhum lado', () => {
    for (const source of [event, series, task]) {
      const p = plan(source, {}, {})
      expect([p.patch, p.body, p.conflict]).toEqual([{}, {}, null])
    }
  })

  it('só o Google mudou: vem para o app e nada volta', () => {
    const p = plan(
      event,
      {},
      {
        summary: 'Reunião com o cliente',
        location: 'Sala 2',
        start: { dateTime: '2026-12-23T10:00:00-03:00' },
        end: { dateTime: '2026-12-23T11:30:00-03:00' },
      },
    )
    expect(p.patch).toEqual({
      title: 'Reunião com o cliente',
      location: 'Sala 2',
      all_day: false,
      starts_at: '2026-12-23T13:00:00.000Z',
      ends_at: '2026-12-23T14:30:00.000Z',
      starts_on: null,
      ends_on: null,
    })
    expect(p.body).toEqual({})
    // Com o espelho novo, a rodada seguinte não acha diferença.
    const next = reconcile({
      type: 'event',
      source: { ...event, ...p.patch },
      mirror: p.mirror(p.after),
      event: p.after,
      previous: null,
      detached: [],
      exceptions: { cancelled: [], moved: [] },
      timeZone: TZ,
      appUrl: APP_URL,
      now: NOW,
    })
    expect([next.patch, next.body, next.conflict]).toEqual([{}, {}, null])
  })

  it('só o app mudou: vai só o campo mudado, para não apagar o resto no Google', () => {
    expect(plan(event, { location: '' }, {}).body).toEqual({ location: '' })
    expect(Object.keys(plan(event, { ends_at: '2026-12-22T19:00:00Z' }, {}).body)).toEqual(['start', 'end'])
  })

  it('campos diferentes se juntam', () => {
    const p = plan(event, { title: 'Reunião geral' }, { location: 'Online' })
    expect(p.patch).toEqual({ location: 'Online' })
    expect(p.body).toEqual({ summary: 'Reunião geral' })
    expect(p.conflict).toBeNull()
  })

  it('o mesmo valor dos dois lados não é conflito', () => {
    const p = plan(event, { title: 'Igual' }, { summary: 'Igual ' })
    expect([p.patch, p.body, p.conflict]).toEqual([{}, {}, null])
  })

  it('o mesmo campo com valores diferentes pede escolha, e os outros seguem', () => {
    const p = plan(event, { title: 'No app', notes: 'Outra' }, { summary: 'No Google', location: 'Online' })
    expect(p.conflict).toEqual({
      at: '2026-12-21T12:00:00.000Z',
      fields: {
        title: {
          app: { title: 'No app' },
          google: { title: 'No Google' },
          seen: { app: 'No app', google: 'No Google' },
        },
      },
    })
    expect(p.patch).toEqual({ location: 'Online' })
    expect(Object.keys(p.body)).toEqual(['description'])

    // Enquanto não se escolhe, a disputa continua a mesma.
    const mirror = p.mirror({ ...p.after, description: p.body.description })
    expect([mirror.app.title, mirror.google.title]).toEqual(['Reunião', 'Reunião'])

    // As duas escolhas de resolve_calendar_conflict: mexem no espelho como o banco faz.
    const seen = p.conflict?.fields.title?.seen
    const again = (changed: Mirror) =>
      reconcile({
        type: 'event',
        source: { ...event, title: 'No app', notes: 'Outra', location: 'Online' },
        mirror: changed,
        event: { ...p.after, description: p.body.description },
        previous: null,
        detached: [],
        exceptions: { cancelled: [], moved: [] },
        timeZone: TZ,
        appUrl: APP_URL,
        now: NOW,
      })
    const without = (side: Mirror['app']) =>
      Object.fromEntries(Object.entries(side).filter(([group]) => group !== 'title'))
    const keepApp = again({
      ...mirror,
      app: without(mirror.app),
      google: { ...mirror.google, title: seen?.google },
    })
    expect([keepApp.patch, keepApp.body, keepApp.conflict]).toEqual([{}, { summary: 'No app' }, null])
    const keepGoogle = again({
      ...mirror,
      google: without(mirror.google),
      app: { ...mirror.app, title: seen?.app },
    })
    expect([keepGoogle.patch, keepGoogle.body, keepGoogle.conflict]).toEqual([
      { title: 'No Google' },
      {},
      null,
    ])
  })

  it('título apagado no Google não apaga o do app: a pessoa decide', () => {
    const p = plan(event, {}, { summary: '' })
    expect(p.patch).toEqual({})
    expect(p.conflict?.fields.title).toMatchObject({ app: { title: 'Reunião' }, google: null })
  })
})

describe('tarefa', () => {
  it('mudar o bloco de lugar muda o prazo; mudar só a duração não é mudança', () => {
    const moved = plan(
      task,
      {},
      {
        start: { dateTime: '2026-12-24T09:00:00-03:00' },
        end: { dateTime: '2026-12-24T09:30:00-03:00' },
      },
    )
    expect(moved.patch).toEqual({ due_at: '2026-12-24T12:00:00.000Z', has_time: true })
    const longer = plan(task, {}, { end: { dateTime: '2026-12-22T20:00:00Z' } })
    expect([longer.patch, longer.body]).toEqual([{}, {}])
  })

  it('virou dia inteiro no Google: muda o dia e mantém o horário', () => {
    const p = plan(task, {}, { start: { date: '2026-12-26' }, end: { date: '2026-12-27' } })
    expect(p.patch).toEqual({ due_at: '2026-12-26T17:00:00.000Z', has_time: true })
  })

  it('o "✓" da tarefa feita não vira parte do título', () => {
    const done = plan(task, { completed_at: '2026-12-21T12:00:00Z' }, { summary: 'Ligar para a Ana' })
    expect(done.patch).toEqual({ title: 'Ligar para a Ana' })
    expect(done.body).toEqual({ summary: '✓ Ligar para a Ana' })
    const again = plan({ ...task, completed_at: '2026-12-21T12:00:00Z' }, {}, { summary: 'Ligar' })
    expect([again.patch, again.conflict]).toEqual([{}, null])
  })
})

describe('notas', () => {
  it('a descrição volta sem o link do app, mesmo quando o Google a transforma em HTML', () => {
    expect(notesFrom(`Um\nDois\n\nEvento no Personal OS: ${APP_URL}/agenda?evento=${ID}`)).toBe('Um\nDois')
    expect(
      notesFrom(
        `Um &amp; dois<br><ul><li>Três</li></ul><p>Evento no Personal OS: <a href="${APP_URL}">${APP_URL}</a></p>`,
      ),
    ).toBe('Um & dois\n- Três')
    // Sem HTML, o sinal de menor é só texto.
    expect(notesFrom('a < b &amp; c')).toBe('a < b &amp; c')
  })
})

describe('séries', () => {
  const first = { day: '2026-12-22', time: '14:00:00' }

  it('lê as regras que o app sabe representar', () => {
    const rule = (line: string, start = first) => appRepeat([line], start, TZ)?.recurrence
    expect(rule('RRULE:FREQ=WEEKLY;WKST=SU;INTERVAL=2;BYDAY=TH,TU')).toBe(
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH',
    )
    expect(rule('RRULE:FREQ=DAILY')).toBe('FREQ=DAILY')
    expect(rule('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1')).toBe('FREQ=MONTHLY;BYMONTHDAY=31')
    expect(rule('RRULE:FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=22')).toBe('FREQ=YEARLY')
    expect(
      rule('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1', { ...first, day: '2028-02-29' }),
    ).toBe('FREQ=YEARLY')
    expect(appRepeat([], first, TZ)).toEqual({ recurrence: null, recurrence_until: null })
  })

  it('o que o app manda volta igual', () => {
    for (const recurrence of [
      'FREQ=WEEKLY;BYDAY=TU,TH',
      'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=31',
      'FREQ=YEARLY',
    ]) {
      const sent = eventToGoogle({ ...event, recurrence, recurrence_until: '2027-06-30' }, TZ, APP_URL)
      expect(appRepeat(sent.recurrence ?? [], first, TZ)).toEqual({
        recurrence,
        recurrence_until: '2027-06-30',
      })
    }
  })

  it('recusa o que o app não sabe: contagem, "segunda terça" e regras por hora', () => {
    for (const line of [
      'RRULE:FREQ=WEEKLY;COUNT=5',
      'RRULE:FREQ=MONTHLY;BYDAY=2TU',
      'RRULE:FREQ=WEEKLY;BYDAY=1MO',
      'RRULE:FREQ=HOURLY',
      'RRULE:FREQ=YEARLY;BYMONTH=6',
      'RDATE:20261229T170000Z',
    ])
      expect(appRepeat([line], first, TZ), line).toBeNull()
    const p = plan(series, {}, { recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU'] })
    expect(p.patch).toEqual({})
    expect(p.conflict?.fields.repeat).toMatchObject({
      app: { recurrence: 'FREQ=WEEKLY;BYDAY=TU' },
      google: null,
    })
  })

  it('"este e os próximos" no Google encerra a série na véspera', () => {
    const p = plan(series, {}, { recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270105T025959Z'] })
    expect(p.patch).toEqual({ recurrence: 'FREQ=WEEKLY;BYDAY=TU', recurrence_until: '2027-01-04' })
  })

  it('dia apagado sozinho no Google é pulado no app, sem voltar para lá', () => {
    const p = plan(series, {}, {}, { exceptions: { cancelled: ['2026-12-29'], moved: [] } })
    expect(p.patch).toEqual({ recurrence_skip: ['2026-12-29'] })
    expect([p.body, p.detached]).toEqual([{}, []])
  })

  it('dia mudado sozinho no Google fica por conta do Google e não é tirado da série de lá', () => {
    const p = plan(
      series,
      { recurrence_skip: ['2027-01-05'] },
      {},
      { exceptions: { cancelled: [], moved: ['2026-12-29'] } },
    )
    expect(p.patch).toEqual({ recurrence_skip: ['2026-12-29', '2027-01-05'] })
    expect(p.detached).toEqual(['2026-12-29'])
    expect(p.body).toEqual({
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU', 'EXDATE;TZID=America/Sao_Paulo:20270105T140000'],
    })
  })

  it('separa o dia apagado, o mudado e o que só tem resposta a convite', () => {
    const master = onGoogle(series)
    const on = (day: string, extra: Partial<RawGoogleEvent>): RawGoogleEvent => ({
      ...master,
      id: `${master.id}_${day}`,
      recurringEventId: master.id,
      originalStartTime: { dateTime: `${day}T14:00:00-03:00` },
      start: { dateTime: `${day}T14:00:00-03:00` },
      end: { dateTime: `${day}T15:00:00-03:00` },
      ...extra,
    })
    expect(
      exceptionsOf(
        master,
        [
          { id: 'x', status: 'cancelled', originalStartTime: { dateTime: '2026-12-29T14:00:00-03:00' } },
          on('2027-01-05', {
            start: { dateTime: '2027-01-05T16:00:00-03:00' },
            end: { dateTime: '2027-01-05T17:00:00-03:00' },
          }),
          on('2027-01-12', {}),
          on('2027-01-19', { summary: 'Só neste dia' }),
        ],
        TZ,
      ),
    ).toEqual({ cancelled: ['2026-12-29'], moved: ['2027-01-05', '2027-01-19'] })
  })
})
