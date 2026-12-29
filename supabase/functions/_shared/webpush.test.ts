// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  createPusher,
  createVapidKeys,
  encrypt,
  fromBase64Url,
  isPushEndpoint,
  toBase64Url,
  vapidHeader,
} from './webpush.ts'

/** Exemplo da RFC 8291, seção 5. */
const RFC = {
  message: 'When I grow up, I want to be a watermelon',
  serverPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  serverPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}

async function rfcKeys(): Promise<CryptoKeyPair> {
  const point = fromBase64Url(RFC.serverPublic)
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: toBase64Url(point.slice(1, 33)),
    y: toBase64Url(point.slice(33)),
  }
  const curve = { name: 'ECDH', namedCurve: 'P-256' }
  return {
    publicKey: await crypto.subtle.importKey('jwk', jwk, curve, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: RFC.serverPrivate }, curve, true, [
      'deriveBits',
    ]),
  }
}

describe('Web Push', () => {
  it('criptografa igual ao exemplo da norma', async () => {
    const body = await encrypt(RFC.message, RFC, { keys: await rfcKeys(), salt: fromBase64Url(RFC.salt) })
    expect(toBase64Url(body)).toBe(RFC.body)
  })

  it('cada envio usa sal e par novos', async () => {
    const [a, b] = await Promise.all([encrypt('oi', RFC), encrypt('oi', RFC)])
    expect(toBase64Url(a)).not.toBe(toBase64Url(b))
  })

  it('assina o VAPID com o par do servidor', async () => {
    const keys = await createVapidKeys()
    const now = Date.parse('2026-12-22T12:00:00Z')
    const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, 'https://app.test', now)
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)
    const [, head = '', claims = '', signature = '', k = ''] = match ?? []
    expect(k).toBe(keys.publicKey)
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims)))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: now / 1000 + 12 * 3600,
      sub: 'https://app.test',
    })
    const publicKey = await crypto.subtle.importKey(
      'raw',
      fromBase64Url(k),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publicKey,
        fromBase64Url(signature),
        new TextEncoder().encode(`${head}.${claims}`),
      ),
    ).toBe(true)
  })

  it('só fala com serviços de push conhecidos', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true)
    expect(isPushEndpoint('https://web.push.apple.com/x')).toBe(true)
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true)
    expect(isPushEndpoint('http://fcm.googleapis.com/x')).toBe(false)
    expect(isPushEndpoint('https://fcm.googleapis.com.mau.test/x')).toBe(false)
    expect(isPushEndpoint('https://kong:8000/rest/v1')).toBe(false)
    expect(isPushEndpoint('nada')).toBe(false)
  })

  it('traduz a resposta do serviço', async () => {
    const keys = await createVapidKeys()
    const device = { id: 'd1', endpoint: 'https://fcm.googleapis.com/x', p256dh: RFC.p256dh, auth: RFC.auth }
    const fetchFn = vi.fn<typeof fetch>()
    const push = createPusher(fetchFn, 'https://app.test', () => 0)
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 201 }))
    expect(await push(device, 'oi', keys)).toBe('sent')
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 410 }))
    expect(await push(device, 'oi', keys)).toBe('gone')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 503 }))
    expect(await push(device, 'oi', keys)).toBe('failed')
    fetchFn.mockRejectedValueOnce(new Error('rede'))
    expect(await push(device, 'oi', keys)).toBe('failed')
    fetchFn.mockClear()
    expect(await push({ ...device, endpoint: 'https://interno/x' }, 'oi', keys)).toBe('gone')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
