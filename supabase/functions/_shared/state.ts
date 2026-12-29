/** u = usuário, n = nonce, e = expira em (ms), r = endereço de volta no app. */
export type StatePayload = { u: string; n: string; e: number; r: string }

export type StateCheck =
  | { ok: true; payload: StatePayload }
  | { ok: false; reason: 'formato' | 'assinatura' | 'expirado' | 'destino' }

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

export async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

export function isAllowedReturn(url: string, appUrls: string[]): boolean {
  try {
    return appUrls.includes(new URL(url).origin)
  } catch {
    return false
  }
}

export async function signState(payload: StatePayload, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)))
  return `${body}.${toBase64Url(await hmac(secret, body))}`
}

export async function verifyState(
  state: string,
  secret: string,
  now: number,
  appUrls: string[],
): Promise<StateCheck> {
  const parts = state.split('.')
  const [body, signature] = parts
  if (parts.length !== 2 || !body || !signature) return { ok: false, reason: 'formato' }

  let given: Uint8Array
  try {
    given = fromBase64Url(signature)
  } catch {
    return { ok: false, reason: 'formato' }
  }
  if (!timingSafeEqual(given, await hmac(secret, body))) return { ok: false, reason: 'assinatura' }

  let payload: StatePayload
  try {
    payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as StatePayload
  } catch {
    return { ok: false, reason: 'formato' }
  }
  if (typeof payload.u !== 'string' || typeof payload.e !== 'number' || typeof payload.r !== 'string')
    return { ok: false, reason: 'formato' }
  if (payload.e < now) return { ok: false, reason: 'expirado' }
  if (!isAllowedReturn(payload.r, appUrls)) return { ok: false, reason: 'destino' }
  return { ok: true, payload }
}
