// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type Config } from '../config.ts'
import { type GoogleClient, GoogleError, type RawGoogleEvent } from '../google.ts'
import { type PullTarget, type Store } from '../store.ts'
import { createCalendarHandler } from './calendar.ts'

const APP = 'https://app.exemplo.test'
const config: Config = {
  supabaseUrl: 'http://kong:8000',
  serviceKey: 'sb_secret_x',
  googleClientId: 'id',
  googleClientSecret: 'segredo',
  appUrls: [APP],
  functionsUrl: 'http://127.0.0.1:54421/functions/v1',
}

const timed = (id: string, extra: Partial<RawGoogleEvent> = {}): RawGoogleEvent => ({
  id,
  summary: id,
  start: { dateTime: '2026-12-21T15:00:00-03:00' },
  end: { dateTime: '2026-12-21T16:00:00-03:00' },
  ...extra,
})

function setup() {
  const google = {
    accessToken: vi.fn(async () => 'acesso'),
    calendars: vi.fn(async () => [
      {
        id: 'ana@gmail.test',
        summary: 'ana@gmail.test',
        accessRole: 'owner' as const,
        primary: true,
        backgroundColor: '#4285f4',
      },
      { id: 'fam', summary: 'Família', accessRole: 'writer' as const, backgroundColor: '#9fe1e7' },
      { id: 'feriados', summary: 'Feriados', accessRole: 'reader' as const },
      { id: 'ocupado', summary: 'Colega', accessRole: 'freeBusyReader' as const },
    ]),
    changes: vi.fn(async () => [] as RawGoogleEvent[]),
    events: vi.fn(async (_token: string, calendarId: string): Promise<RawGoogleEvent[]> => {
      if (calendarId === 'fam')
        return [
          timed('consulta'),
          timed('post1', { extendedProperties: { private: { personalOsId: 't1' } } }),
        ]
      if (calendarId === 'feriados')
        return [{ id: 'natal', summary: 'Natal', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }]
      return []
    }),
  }
  const store = {
    userFromJwt: vi.fn(async (jwt: string) => (jwt === 'jwt-bom' ? 'u1' : null)),
    account: vi.fn(async () => ({
      email: 'ana@gmail.test',
      status: 'ok' as 'ok' | 'revoked',
      refreshToken: 'renova',
      timeZone: 'America/Sao_Paulo',
      preferences: {},
    })),
    markRevoked: vi.fn(async () => {}),
    pullTargets: vi.fn(async () => [] as PullTarget[]),
    markPulled: vi.fn(async () => {}),
    detachedDays: vi.fn(async (): Promise<Record<string, string[]>> => ({})),
  }
  const handler = createCalendarHandler({
    config,
    google: google as unknown as GoogleClient,
    store: store as unknown as Store,
    now: () => Date.parse('2026-12-21T12:00:00.000Z'),
  })
  return { google, store, handler }
}

let t: ReturnType<typeof setup>
beforeEach(() => {
  t = setup()
})

const call = (body: unknown, jwt = 'jwt-bom') =>
  t.handler(
    new Request('http://127.0.0.1:54421/functions/v1/google-calendar', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, Origin: APP, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
const week = { action: 'events', from: '2026-12-21T03:00:00.000Z', to: '2026-12-28T03:00:00.000Z' }

describe('google-calendar', () => {
  it('sem sessão, 401', async () => {
    expect((await call({ action: 'calendars' }, 'jwt-ruim')).status).toBe(401)
  })

  it('sem conta, avisa "desconectado"; conta revogada, "reconnect" sem chamar o Google', async () => {
    t.store.account.mockResolvedValueOnce(null as never)
    expect(await (await call({ action: 'calendars' })).json()).toEqual({ error: 'desconectado' })
    t.store.account.mockResolvedValueOnce({ ...(await t.store.account()), status: 'revoked' })
    expect(await (await call({ action: 'calendars' })).json()).toEqual({ error: 'reconnect' })
    expect(t.google.accessToken).not.toHaveBeenCalled()
  })

  it('token recusado marca a conta e pede reconexão', async () => {
    t.google.accessToken.mockRejectedValueOnce(new GoogleError(400, 'invalid_grant', 'revogado'))
    expect(await (await call({ action: 'calendars' })).json()).toEqual({ error: 'reconnect' })
    expect(t.store.markRevoked).toHaveBeenCalledWith('u1')
  })

  it('lista as agendas com nome, cor e se dá para escrever', async () => {
    const body = (await (await call({ action: 'calendars' })).json()) as { calendars: unknown[] }
    expect(body.calendars).toEqual([
      { id: 'ana@gmail.test', name: 'ana@gmail.test', color: '#4285f4', primary: true, writable: true },
      { id: 'fam', name: 'Família', color: '#9fe1e7', primary: false, writable: true },
      { id: 'feriados', name: 'Feriados', color: '', primary: false, writable: false },
      { id: 'ocupado', name: 'Colega', color: '', primary: false, writable: false },
    ])
  })

  it('junta os eventos das agendas legíveis, sem o que o app espelhou', async () => {
    const body = (await (await call(week)).json()) as { events: Array<{ id: string }>; partial: boolean }
    expect(body.events.map((e) => e.id).sort()).toEqual(['consulta', 'natal'])
    expect(body.partial).toBe(false)
    expect(t.google.events).not.toHaveBeenCalledWith('acesso', 'ocupado', expect.anything())
  })

  it('uma agenda com erro não derruba as outras', async () => {
    t.google.events.mockImplementation(async (_token: string, calendarId: string) => {
      if (calendarId === 'feriados') throw new GoogleError(500, 'backendError', 'caiu')
      return calendarId === 'fam' ? [timed('consulta')] : []
    })
    const body = (await (await call(week)).json()) as { events: Array<{ id: string }>; partial: boolean }
    expect(body.events.map((e) => e.id)).toEqual(['consulta'])
    expect(body.partial).toBe(true)
  })

  it('recusa intervalo inválido ou maior que 62 dias', async () => {
    expect((await call({ ...week, to: '2027-03-01T03:00:00.000Z' })).status).toBe(400)
    expect((await call({ ...week, from: 'ontem' })).status).toBe(400)
    expect((await call({ ...week, to: week.from })).status).toBe(400)
  })

  it('Google fora do ar ao listar agendas: 502', async () => {
    t.google.calendars.mockRejectedValueOnce(new GoogleError(503, 'backendError', 'fora'))
    const res = await call({ action: 'calendars' })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'google' })
  })

  it('busca antes o que mudou nos itens do app e mostra o dia que mudou sozinho no Google', async () => {
    const id = 'pos0b9c7f1e2a4d4c3b9e8f1a2b3c4d5e6f'
    const ours = {
      recurringEventId: id,
      extendedProperties: { private: { personalOsId: '0b9c7f1e-2a4d-4c3b-9e8f-1a2b3c4d5e6f' } },
    }
    t.google.events.mockImplementation(async (_token, calendarId) =>
      calendarId === 'fam'
        ? [
            timed('mudado', { ...ours, originalStartTime: { dateTime: '2026-12-22T14:00:00-03:00' } }),
            timed('normal', { ...ours, originalStartTime: { dateTime: '2026-12-23T14:00:00-03:00' } }),
          ]
        : [],
    )
    t.store.detachedDays.mockResolvedValueOnce({ [id]: ['2026-12-22'] })
    t.store.pullTargets.mockResolvedValueOnce([
      { user_id: 'u1', pulled_at: '2026-12-21T11:00:00Z', calendars: ['fam'] },
    ])
    const body = (await (await call(week)).json()) as { events: Array<{ id: string }>; pulled: number }
    expect(body.events.map((e) => e.id)).toEqual(['mudado'])
    expect(t.google.changes).toHaveBeenCalledWith('acesso', 'fam', '2026-12-21T10:59:00.000Z')
  })

  it('se a busca falhar, a agenda aparece mesmo assim', async () => {
    t.store.pullTargets.mockRejectedValueOnce(new Error('caiu'))
    const body = (await (await call(week)).json()) as { events: unknown[]; pulled: number }
    expect([body.events.length, body.pulled]).toEqual([2, 0])
  })
})
