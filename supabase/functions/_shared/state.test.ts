// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { isAllowedReturn, signState, timingSafeEqual, verifyState } from './state.ts'

const apps = ['http://localhost:5190', 'https://app.exemplo.test']
const NOW = 1_800_000_000_000
const payload = { u: 'u1', n: 'nonce', e: NOW + 600_000, r: 'https://app.exemplo.test/preferencias' }

describe('state do OAuth', () => {
  it('assina e confere', async () => {
    const state = await signState(payload, 'segredo')
    expect(await verifyState(state, 'segredo', NOW, apps)).toEqual({ ok: true, payload })
  })

  it('recusa state alterado, de outro segredo ou sem formato', async () => {
    const state = await signState(payload, 'segredo')
    const [, sig] = state.split('.')
    const forged = `${btoa(JSON.stringify({ ...payload, u: 'u2' })).replace(/=+$/, '')}.${sig}`
    expect(await verifyState(forged, 'segredo', NOW, apps)).toEqual({ ok: false, reason: 'assinatura' })
    expect(await verifyState(state, 'outro', NOW, apps)).toEqual({ ok: false, reason: 'assinatura' })
    expect(await verifyState('lixo', 'segredo', NOW, apps)).toEqual({ ok: false, reason: 'formato' })
    expect(await verifyState('a.b.c', 'segredo', NOW, apps)).toEqual({ ok: false, reason: 'formato' })
  })

  it('recusa state vencido ou com volta para fora do app', async () => {
    const old = await signState({ ...payload, e: NOW - 1 }, 'segredo')
    expect(await verifyState(old, 'segredo', NOW, apps)).toEqual({ ok: false, reason: 'expirado' })
    const away = await signState({ ...payload, r: 'https://golpe.test/preferencias' }, 'segredo')
    expect(await verifyState(away, 'segredo', NOW, apps)).toEqual({ ok: false, reason: 'destino' })
  })

  it('aceita só endereços de volta do app', () => {
    expect(isAllowedReturn('http://localhost:5190/preferencias', apps)).toBe(true)
    expect(isAllowedReturn('https://app.exemplo.test.golpe.test/preferencias', apps)).toBe(false)
    expect(isAllowedReturn('javascript:alert(1)', apps)).toBe(false)
    expect(isAllowedReturn('não é url', apps)).toBe(false)
  })

  it('compara bytes sem atalho', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true)
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false)
    expect(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(false)
  })
})
