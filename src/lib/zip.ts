/**
 * ZIP sem biblioteca: o bastante para a cópia de segurança abrir em qualquer computador e voltar para o
 * app. Texto vai comprimido; o que já chega como arquivo (foto, PDF) vai como está. Os pedaços ficam em
 * `Blob`, para um arquivo grande não precisar caber inteiro na memória.
 */
export type ZipFile = { path: string; data: string | Blob; at?: Date }
export type ZipEntry = { path: string; size: number; text: () => Promise<string>; blob: () => Promise<Blob> }

export class ZipError extends Error {}

const LOCAL = 0x04034b50
const CENTRAL = 0x02014b50
const END = 0x06054b50
const DEFLATE = 8
/** Nomes em UTF-8. */
const UTF8 = 0x0800
/** Sem ZIP64: até 4 GB e 65 mil arquivos. O espaço de arquivos do app é de 1 GB. */
const MAX_SIZE = 0xffffffff
const MAX_FILES = 0xffff
const CHUNK = 1 << 20

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

async function crc32(data: Blob): Promise<number> {
  let crc = 0xffffffff
  for (let at = 0; at < data.size; at += CHUNK) {
    const bytes = new Uint8Array(await data.slice(at, at + CHUNK).arrayBuffer())
    for (const byte of bytes) crc = (TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const through = (data: Blob, stream: CompressionStream | DecompressionStream) =>
  new Response(data.stream().pipeThrough(stream)).blob()

/** Navegador antigo não comprime: o arquivo sai maior, mas sai. */
async function deflate(data: Blob): Promise<Blob | null> {
  if (typeof CompressionStream !== 'function' || !data.size) return null
  try {
    const packed = await through(data, new CompressionStream('deflate-raw'))
    return packed.size < data.size ? packed : null
  } catch {
    return null
  }
}

/** Data e hora no formato do MS-DOS, em passos de dois segundos. */
function dosTime(at: Date): [time: number, date: number] {
  const year = Math.max(1980, at.getFullYear())
  return [
    (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1),
    ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate(),
  ]
}

/** Monta um cabeçalho: cada campo é [valor, bytes]. */
function header(fields: [value: number, bytes: 2 | 4][]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(fields.reduce((sum, [, size]) => sum + size, 0))
  const view = new DataView(bytes.buffer)
  let at = 0
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
    at += size
  }
  return bytes
}

export async function writeZip(files: ZipFile[]): Promise<Blob> {
  if (files.length > MAX_FILES) throw new ZipError('São arquivos demais para um ZIP só.')
  const parts: BlobPart[] = []
  const index: BlobPart[] = []
  let offset = 0
  let indexSize = 0
  for (const { path, data, at = new Date() } of files) {
    const name = new TextEncoder().encode(path)
    const body = new Blob([data])
    const packed = typeof data === 'string' ? await deflate(body) : null
    const stored = packed ?? body
    const [time, date] = dosTime(at)
    const common: [number, 2 | 4][] = [
      [20, 2],
      [UTF8, 2],
      [packed ? DEFLATE : 0, 2],
      [time, 2],
      [date, 2],
      [await crc32(body), 4],
      [stored.size, 4],
      [body.size, 4],
      [name.length, 2],
      [0, 2],
    ]
    const local = header([[LOCAL, 4], ...common])
    const central = header([
      [CENTRAL, 4],
      [20, 2],
      ...common,
      [0, 2], // comentário
      [0, 2], // disco
      [0, 2],
      [0, 4],
      [offset, 4],
    ])
    parts.push(local, name, stored)
    index.push(central, name)
    offset += local.length + name.length + stored.size
    indexSize += central.length + name.length
    if (offset + indexSize > MAX_SIZE) throw new ZipError('O arquivo passaria de 4 GB.')
  }
  const end = header([
    [END, 4],
    [0, 2],
    [0, 2],
    [files.length, 2],
    [files.length, 2],
    [indexSize, 4],
    [offset, 4],
    [0, 2],
  ])
  return new Blob([...parts, ...index, end], { type: 'application/zip' })
}

const viewOf = async (data: Blob) => new DataView(await data.arrayBuffer())

/** Lê só o índice; o conteúdo de cada arquivo vem quando for pedido. */
export async function readZip(zip: Blob): Promise<ZipEntry[]> {
  // O fim do índice está nos últimos 22 bytes, ou antes, se houver comentário.
  const tail = await viewOf(zip.slice(-(22 + 0xffff)))
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== END) end -= 1
  if (end < 0) throw new ZipError('Este arquivo não é um ZIP, ou está incompleto.')
  const count = tail.getUint16(end + 10, true)
  const size = tail.getUint32(end + 12, true)
  const start = tail.getUint32(end + 16, true)
  const index = await viewOf(zip.slice(start, start + size))
  const entries: ZipEntry[] = []
  let at = 0
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > index.byteLength || index.getUint32(at, true) !== CENTRAL)
      throw new ZipError('O arquivo está incompleto.')
    const method = index.getUint16(at + 10, true)
    const crc = index.getUint32(at + 16, true)
    const packed = index.getUint32(at + 20, true)
    const full = index.getUint32(at + 24, true)
    const nameSize = index.getUint16(at + 28, true)
    const skip = index.getUint16(at + 30, true) + index.getUint16(at + 32, true)
    const from = index.getUint32(at + 42, true)
    const path = new TextDecoder().decode(new Uint8Array(index.buffer, at + 46, nameSize))
    at += 46 + nameSize + skip
    if (path.endsWith('/')) continue

    const blob = async () => {
      const local = await viewOf(zip.slice(from, from + 30))
      if (local.byteLength < 30 || local.getUint32(0, true) !== LOCAL || ![0, DEFLATE].includes(method))
        throw new ZipError('O arquivo está incompleto.')
      const body = from + 30 + local.getUint16(26, true) + local.getUint16(28, true)
      const stored = zip.slice(body, body + packed)
      const data = method === DEFLATE ? await inflate(stored, full) : stored
      if (data.size !== full || (await crc32(data)) !== crc) throw new ZipError(`${path} está danificado.`)
      return data
    }
    entries.push({ path, size: full, blob, text: async () => (await blob()).text() })
  }
  return entries
}

/** Para no tamanho anunciado: um arquivo mal-intencionado não enche a memória. */
async function inflate(packed: Blob, size: number): Promise<Blob> {
  const reader = packed.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: BlobPart[] = []
  let read = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return new Blob(parts)
      read += value.length
      if (read > size) throw new ZipError('O arquivo está danificado.')
      parts.push(value)
    }
  } catch (error) {
    throw error instanceof ZipError ? error : new ZipError('O arquivo está danificado.')
  }
}
