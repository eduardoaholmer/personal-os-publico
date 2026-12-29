/**
 * Web Push sem biblioteca: mensagem criptografada para o aparelho (RFC 8291, aes128gcm) e
 * identificação do servidor (VAPID, RFC 8292). O serviço de push do navegador só repassa;
 * quem lê é o aparelho.
 */
type Bytes = Uint8Array<ArrayBuffer>

export type Device = { id: string; endpoint: string; p256dh: string; auth: string }
export type VapidKeys = { publicKey: string; privateJwk: JsonWebKey }

const encoder = new TextEncoder()
const P256 = { name: 'ECDH', namedCurve: 'P-256' }
const SIGN = { name: 'ECDSA', namedCurve: 'P-256' }
const RECORD_SIZE = 4096

export function toBase64Url(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Bytes {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8),
  )
}

/** `fixed` só nos testes: a norma traz um exemplo com par e sal conhecidos. */
export async function encrypt(
  message: string,
  device: Pick<Device, 'p256dh' | 'auth'>,
  fixed?: { keys: CryptoKeyPair; salt: Bytes },
): Promise<Bytes> {
  const keys = fixed?.keys ?? (await crypto.subtle.generateKey(P256, true, ['deriveBits']))
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const devicePublic = fromBase64Url(device.p256dh)
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: await crypto.subtle.importKey('raw', devicePublic, P256, false, []) },
      keys.privateKey,
      256,
    ),
  )
  const secret = await hkdf(
    fromBase64Url(device.auth),
    shared,
    concat(encoder.encode('WebPush: info\0'), devicePublic, serverPublic),
    32,
  )
  const contentKey = await hkdf(salt, secret, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, secret, encoder.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  // O 2 no fim marca o último (e único) registro.
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    aes,
    concat(encoder.encode(message), new Uint8Array([2])),
  )
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, RECORD_SIZE)
  return concat(salt, size, new Uint8Array([serverPublic.length]), serverPublic, new Uint8Array(sealed))
}

export async function createVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify'])
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}

/** Cabeçalho Authorization: prova ao serviço de push quem está mandando. Vale 12 horas. */
export async function vapidHeader(
  endpoint: string,
  keys: VapidKeys,
  subject: string,
  now: number,
): Promise<string> {
  const part = (value: unknown) => toBase64Url(encoder.encode(JSON.stringify(value)))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, SIGN, false, ['sign'])
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    encoder.encode(unsigned),
  )
  return `vapid t=${unsigned}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`
}

const HOSTS = ['fcm.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com']

/** O endereço vem do aparelho: só fala com os serviços de push conhecidos, nunca com a rede interna. */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return (
      url.protocol === 'https:' &&
      url.port === '' &&
      HOSTS.some((host) => (host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host))
    )
  } catch {
    return false
  }
}

/** 'gone': o aparelho desligou os avisos ou o endereço não serve; pode esquecer. */
export type Delivery = 'sent' | 'gone' | 'failed'

export type Pusher = (device: Device, message: string, keys: VapidKeys) => Promise<Delivery>

export function createPusher(fetchFn: typeof fetch, subject: string, now: () => number): Pusher {
  return async (device, message, keys) => {
    if (!isPushEndpoint(device.endpoint)) return 'gone'
    try {
      const res = await fetchFn(device.endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          Authorization: await vapidHeader(device.endpoint, keys, subject, now()),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          // Aparelho desligado por mais de 1 hora: o lembrete já não serve.
          TTL: '3600',
          Urgency: 'high',
        },
        body: await encrypt(message, device),
      })
      if (res.ok) return 'sent'
      if (res.status === 404 || res.status === 410) return 'gone'
      console.error('push', new URL(device.endpoint).hostname, res.status)
      return 'failed'
    } catch (error) {
      console.error('push', error instanceof Error ? error.message : error)
      return 'failed'
    }
  }
}
