// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { type Config } from './config.ts'
import { fakeFetch } from './fake-fetch.ts'
import { createRestStore, type LinkRow } from './store.ts'

const config = (serviceKey: string): Config => ({
  supabaseUrl: 'http://kong:8000',
  serviceKey,
  googleClientId: 'id',
  googleClientSecret: 'segredo',
  appUrls: ['http://localhost:5190'],
  functionsUrl: 'http://127.0.0.1:54421/functions/v1',
})
const RPC = 'http://kong:8000/rest/v1/rpc/'

const link: LinkRow = {
  user_id: 'u1',
  source_type: 'task',
  source_id: 't1',
  status: 'pending',
  google_calendar_id: null,
  google_event_id: null,
  attempts: 0,
  next_attempt_at: null,
  error: null,
  mirror: null,
  conflict: null,
  detached_days: [],
  updated_at: '2026-12-21T12:00:00.123456+00:00',
}

describe('banco pelo servidor', () => {
  it('as funções do app não atendem o conector do Claude', async () => {
    const { fetch, requests } = fakeFetch([
      { method: 'GET', url: 'http://kong:8000/auth/v1/user', reply: { body: { id: 'u1' } } },
    ])
    const store = createRestStore(fetch, config('sb_secret_x'))
    const token = (claims: object) => `x.${btoa(JSON.stringify(claims))}.y`
    expect(await store.userFromJwt(token({ sub: 'u1', client_id: 'c1' }))).toBeNull()
    expect(requests).toHaveLength(0)
    expect(await store.userFromJwt(token({ sub: 'u1' }))).toBe('u1')
  })

  it('chama as funções com a chave secreta nova só no apikey', async () => {
    const { fetch, requests } = fakeFetch([
      { method: 'POST', url: `${RPC}gcal_save_account`, reply: { status: 204 } },
    ])
    const store = createRestStore(fetch, config('sb_secret_abc'))
    await store.saveAccount({
      userId: 'u1',
      email: 'ana@gmail.test',
      refreshToken: 'renova',
      scopes: ['a', 'b'],
      targetCalendarId: 'familia@group.calendar.google.com',
    })
    expect(requests[0]?.headers.apikey).toBe('sb_secret_abc')
    expect(requests[0]?.headers.authorization).toBeUndefined()
    expect(JSON.parse(requests[0]?.body ?? '')).toEqual({
      p_user: 'u1',
      p_email: 'ana@gmail.test',
      p_refresh_token: 'renova',
      p_scopes: ['a', 'b'],
      p_target: 'familia@group.calendar.google.com',
    })
  })

  it('com a service_role antiga (JWT), manda também o Authorization', async () => {
    const { fetch, requests } = fakeFetch([
      { method: 'POST', url: `${RPC}gcal_mark_revoked`, reply: { status: 204 } },
    ])
    await createRestStore(fetch, config('eyJhbGciOi.x.y')).markRevoked('u1')
    expect(requests[0]?.headers.authorization).toBe('Bearer eyJhbGciOi.x.y')
  })

  it('lê a conta e devolve null sem conta', async () => {
    const { fetch } = fakeFetch([
      {
        method: 'POST',
        url: `${RPC}gcal_account`,
        reply: (req) =>
          JSON.parse(req.body).p_user === 'u1'
            ? {
                body: {
                  email: 'ana@gmail.test',
                  status: 'ok',
                  refresh_token: 'renova',
                  time_zone: 'America/Sao_Paulo',
                  preferences: { gcal_hidden_calendar_ids: ['x'] },
                },
              }
            : { body: null },
      },
    ])
    const store = createRestStore(fetch, config('sb_secret_abc'))
    expect(await store.account('u1')).toEqual({
      email: 'ana@gmail.test',
      status: 'ok',
      refreshToken: 'renova',
      timeZone: 'America/Sao_Paulo',
      preferences: { gcal_hidden_calendar_ids: ['x'] },
    })
    expect(await store.account('u2')).toBeNull()
  })

  it('descobre o usuário pelo token da sessão', async () => {
    const { fetch, requests } = fakeFetch([
      {
        method: 'GET',
        url: 'http://kong:8000/auth/v1/user',
        reply: (req) =>
          req.headers.authorization === 'Bearer jwt-bom' ? { body: { id: 'u1' } } : { status: 401, body: {} },
      },
    ])
    const store = createRestStore(fetch, config('sb_secret_abc'))
    expect(await store.userFromJwt('jwt-bom')).toBe('u1')
    expect(await store.userFromJwt('jwt-ruim')).toBeNull()
    expect(requests[0]?.headers.apikey).toBe('sb_secret_abc')
  })

  it('grava o resultado condicionado ao updated_at lido', async () => {
    const { fetch, requests } = fakeFetch([
      { method: 'POST', url: `${RPC}gcal_finish_link`, reply: { body: false } },
    ])
    const store = createRestStore(fetch, config('sb_secret_abc'))
    expect(await store.finishLink(link, { outcome: 'gone' })).toBe(false)
    expect(JSON.parse(requests[0]?.body ?? '')).toEqual({
      p_user: 'u1',
      p_type: 'task',
      p_id: 't1',
      p_expected: '2026-12-21T12:00:00.123456+00:00',
      p_result: { outcome: 'gone' },
    })
  })

  it('erro do banco vira exceção com o nome da função', async () => {
    const { fetch } = fakeFetch([
      { method: 'POST', url: `${RPC}gcal_due_links`, reply: { status: 500, body: { message: 'caiu' } } },
    ])
    await expect(createRestStore(fetch, config('sb_secret_abc')).dueLinks(100)).rejects.toThrow(
      'gcal_due_links: 500',
    )
  })
})
