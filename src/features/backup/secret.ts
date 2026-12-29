/**
 * O arquivo de Finanças com senha: AES-GCM de 256 bits, com a chave tirada da senha por PBKDF2.
 * A senha não fica guardada em lugar nenhum. Sem ela, ninguém abre o arquivo, nem o app.
 *
 * Formato: a marca, o sal (16 bytes), o vetor inicial (12 bytes) e o conteúdo cifrado.
 */
const MARK = new TextEncoder().encode('POSCOFRE1')
const SALT = 16
const IV = 12
const ROUNDS = 600_000

export const MIN_PASSWORD = 8

export class WrongPassword extends Error {}

async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>, use: 'encrypt' | 'decrypt') {
  // A mesma senha digitada em outro teclado pode vir com o acento separado da letra.
  const secret = new TextEncoder().encode(password.normalize('NFC'))
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  )
}

export async function lock(data: Blob, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT))
  const iv = crypto.getRandomValues(new Uint8Array(IV))
  const key = await keyFrom(password, salt, 'encrypt')
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await data.arrayBuffer())
  return new Blob([MARK, salt, iv, secret], { type: 'application/octet-stream' })
}

export async function isLocked(file: Blob): Promise<boolean> {
  const start = new Uint8Array(await file.slice(0, MARK.length).arrayBuffer())
  return start.length === MARK.length && MARK.every((byte, i) => byte === start[i])
}

export async function unlock(file: Blob, password: string): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const [saltAt, ivAt, bodyAt] = [MARK.length, MARK.length + SALT, MARK.length + SALT + IV]
  const key = await keyFrom(password, bytes.slice(saltAt, ivAt), 'decrypt')
  try {
    const iv = bytes.slice(ivAt, bodyAt)
    return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.slice(bodyAt))])
  } catch {
    throw new WrongPassword('Senha errada.')
  }
}
