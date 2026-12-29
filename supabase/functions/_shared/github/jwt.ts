/** O GitHub entrega a chave em PKCS#1 ("BEGIN RSA PRIVATE KEY"); o WebCrypto só lê PKCS#8. */
const RSA_HEADER = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]

/** Um campo ASN.1: a etiqueta, o tamanho e o conteúdo. */
function field(tag: number, content: Uint8Array): Uint8Array {
  const size = content.length
  const head = size < 0x80 ? [size] : size < 0x100 ? [0x81, size] : [0x82, size >> 8, size & 0xff]
  return Uint8Array.from([tag, ...head, ...content])
}

function pkcs8Of(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
  if (!pem.includes('BEGIN RSA PRIVATE KEY')) return der
  const key = field(0x04, der)
  return new Uint8Array(field(0x30, Uint8Array.from([0x02, 0x01, 0x00, ...RSA_HEADER, ...key])))
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** O crachá do app no GitHub. Vale nove minutos; o GitHub aceita dez. */
export async function appJwt(appId: number, pem: string, now: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8Of(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const encoder = new TextEncoder()
  const part = (value: unknown) => base64Url(encoder.encode(JSON.stringify(value)))
  const seconds = Math.floor(now / 1000)
  // Um minuto para trás: o relógio daqui pode estar adiantado.
  const claims = { iat: seconds - 60, exp: seconds + 9 * 60, iss: String(appId) }
  const data = `${part({ alg: 'RS256', typ: 'JWT' })}.${part(claims)}`
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(data))
  return `${data}.${base64Url(new Uint8Array(signature))}`
}
