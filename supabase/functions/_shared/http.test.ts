// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { bearer, corsHeaders, json, redirect, routeOf } from './http.ts'

const apps = ['http://localhost:5190', 'https://app.exemplo.test']

describe('HTTP das funções', () => {
  it('libera CORS só para os endereços do app', () => {
    expect(corsHeaders('https://app.exemplo.test', apps)['Access-Control-Allow-Origin']).toBe(
      'https://app.exemplo.test',
    )
    expect(corsHeaders('https://outro.test', apps)['Access-Control-Allow-Origin']).toBe(
      'http://localhost:5190',
    )
    expect(corsHeaders(null, apps)['Access-Control-Allow-Headers']).toContain('authorization')
  })

  it('acha a rota depois do nome da função, com ou sem /functions/v1', () => {
    expect(routeOf(new Request('http://x/functions/v1/google-oauth/start'), 'google-oauth')).toBe('start')
    expect(routeOf(new Request('http://x/google-oauth/callback?code=1'), 'google-oauth')).toBe('callback')
    expect(routeOf(new Request('http://x/google-oauth'), 'google-oauth')).toBe('')
  })

  it('lê o token do cabeçalho Authorization', () => {
    expect(bearer(new Request('http://x', { headers: { Authorization: 'Bearer abc.def' } }))).toBe('abc.def')
    expect(bearer(new Request('http://x'))).toBeNull()
  })

  it('responde JSON e redireciona sem cache', async () => {
    const res = json({ ok: true }, 201, { 'X-Teste': '1' })
    expect(res.status).toBe(201)
    expect(res.headers.get('X-Teste')).toBe('1')
    expect(await res.json()).toEqual({ ok: true })
    const back = redirect('https://app.exemplo.test/preferencias?google=conectado')
    expect(back.status).toBe(302)
    expect(back.headers.get('Location')).toBe('https://app.exemplo.test/preferencias?google=conectado')
    expect(back.headers.get('Cache-Control')).toBe('no-store')
  })
})
