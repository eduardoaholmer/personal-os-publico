// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type Config } from '../config.ts'
import { type GoogleClient, SCOPES } from '../google.ts'
import { signState, verifyState } from '../state.ts'
import { type Store } from '../store.ts'
import { createOAuthHandler } from './oauth.ts'

const NOW = 1_800_000_000_000
const APP = 'https://app.exemplo.test'
const config: Config = {
  supabaseUrl: 'http://kong:8000',
  serviceKey: 'sb_secret_x',
  googleClientId: 'id',
  googleClientSecret: 'segredo',
  appUrls: ['http://localhost:5190', APP],
  functionsUrl: 'http://127.0.0.1:54421/functions/v1',
}
const FN = 'http://127.0.0.1:54421/functions/v1/google-oauth'

function setup() {
  const google = {
    authUrl: vi.fn(({ state }: { state: string }) => `https://accounts.google.test/auth?state=${state}`),
    exchangeCode: vi.fn(
      async (): Promise<{ accessToken: string; refreshToken: string | null; scopes: string[] }> => ({
        accessToken: 'acesso',
        refreshToken: 'renova',
        scopes: SCOPES,
      }),
    ),
    calendars: vi.fn(async () => [
      { id: 'ana@gmail.test', summary: 'ana@gmail.test', accessRole: 'owner' as const, primary: true },
      { id: 'fam@group.calendar.google.com', summary: 'Família', accessRole: 'writer' as const },
    ]),
    revoke: vi.fn(async () => {}),
  }
  const store = {
    userFromJwt: vi.fn(async (jwt: string) => (jwt === 'jwt-bom' ? 'u1' : null)),
    secrets: vi.fn(async () => ({ stateSecret: 'segredo-state', syncSecret: 'segredo-sync' })),
    saveAccount: vi.fn(async () => {}),
    account: vi.fn(async () => ({
      email: 'ana@gmail.test',
      status: 'ok' as const,
      refreshToken: 'renova',
      timeZone: 'America/Sao_Paulo',
      preferences: {},
    })),
    deleteAccount: vi.fn(async () => {}),
  }
  const handler = createOAuthHandler({
    config,
    google: google as unknown as GoogleClient,
    store: store as unknown as Store,
    now: () => NOW,
    nonce: () => 'nonce',
  })
  return { google, store, handler }
}

let t: ReturnType<typeof setup>
beforeEach(() => {
  t = setup()
})

const post = (route: string, body: unknown, jwt = 'jwt-bom') =>
  new Request(`${FN}/${route}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, Origin: APP, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

async function goodState(patch: Record<string, unknown> = {}) {
  return signState(
    { u: 'u1', n: 'nonce', e: NOW + 60_000, r: `${APP}/preferencias`, ...patch },
    'segredo-state',
  )
}
const callback = (query: string) => new Request(`${FN}/callback?${query}`)
const location = (res: Response) => res.headers.get('Location')

describe('google-oauth', () => {
  it('responde o preflight com CORS do app', async () => {
    const res = await t.handler(new Request(`${FN}/start`, { method: 'OPTIONS', headers: { Origin: APP } }))
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP)
  })

  it('start: sem sessão, 401; volta para fora do app, 400', async () => {
    expect((await t.handler(post('start', { returnTo: `${APP}/preferencias` }, 'jwt-ruim'))).status).toBe(401)
    const away = await t.handler(post('start', { returnTo: 'https://golpe.test/preferencias' }))
    expect(away.status).toBe(400)
    expect(await away.json()).toEqual({ error: 'destino' })
  })

  it('start: devolve o endereço do Google com state assinado por 10 minutos', async () => {
    const res = await t.handler(post('start', { returnTo: `${APP}/preferencias` }))
    expect(res.status).toBe(200)
    const { url } = (await res.json()) as { url: string }
    expect(t.google.authUrl).toHaveBeenCalledWith(expect.objectContaining({ redirectUri: `${FN}/callback` }))
    const state = new URL(url).searchParams.get('state') ?? ''
    expect(await verifyState(state, 'segredo-state', NOW, config.appUrls)).toEqual({
      ok: true,
      payload: { u: 'u1', n: 'nonce', e: NOW + 600_000, r: `${APP}/preferencias` },
    })
  })

  it('callback: state ruim volta para o primeiro endereço do app', async () => {
    const res = await t.handler(callback('code=c&state=lixo'))
    expect(res.status).toBe(302)
    expect(location(res)).toBe('http://localhost:5190/preferencias?google=erro&motivo=estado')
  })

  it('callback: recusa no Google vira "negado"', async () => {
    const res = await t.handler(callback(`error=access_denied&state=${await goodState()}`))
    expect(location(res)).toBe(`${APP}/preferencias?google=erro&motivo=negado`)
    expect(t.store.saveAccount).not.toHaveBeenCalled()
  })

  it('callback: permissão faltando ou sem token de renovação', async () => {
    t.google.exchangeCode.mockResolvedValueOnce({
      accessToken: 'a',
      refreshToken: 'r',
      scopes: [SCOPES[0] ?? ''],
    })
    expect(location(await t.handler(callback(`code=c&state=${await goodState()}`)))).toBe(
      `${APP}/preferencias?google=erro&motivo=permissao`,
    )
    t.google.exchangeCode.mockResolvedValueOnce({ accessToken: 'a', refreshToken: null, scopes: SCOPES })
    expect(location(await t.handler(callback(`code=c&state=${await goodState()}`)))).toBe(
      `${APP}/preferencias?google=erro&motivo=sem-token`,
    )
  })

  it('callback: grava a conta com a agenda Família e volta conectado', async () => {
    const res = await t.handler(callback(`code=c0d&state=${await goodState()}`))
    expect(t.google.exchangeCode).toHaveBeenCalledWith({ code: 'c0d', redirectUri: `${FN}/callback` })
    expect(t.store.saveAccount).toHaveBeenCalledWith({
      userId: 'u1',
      email: 'ana@gmail.test',
      refreshToken: 'renova',
      scopes: SCOPES,
      targetCalendarId: 'fam@group.calendar.google.com',
    })
    expect(location(res)).toBe(`${APP}/preferencias?google=conectado`)
  })

  it('callback: falha inesperada vira "falha"', async () => {
    t.google.exchangeCode.mockRejectedValueOnce(new Error('rede'))
    expect(location(await t.handler(callback(`code=c&state=${await goodState()}`)))).toBe(
      `${APP}/preferencias?google=erro&motivo=falha`,
    )
  })

  it('disconnect: revoga no Google e apaga a conta', async () => {
    const res = await t.handler(post('disconnect', {}))
    expect(await res.json()).toEqual({ ok: true })
    expect(t.google.revoke).toHaveBeenCalledWith('renova')
    expect(t.store.deleteAccount).toHaveBeenCalledWith('u1')
  })

  it('disconnect: apaga a conta mesmo se o Google não responder', async () => {
    t.google.revoke.mockRejectedValueOnce(new Error('rede'))
    expect((await t.handler(post('disconnect', {}))).status).toBe(200)
    expect(t.store.deleteAccount).toHaveBeenCalledWith('u1')
  })
})
