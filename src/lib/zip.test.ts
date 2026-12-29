// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { readZip, writeZip, ZipError } from './zip'

const long = 'ação de graças, linha repetida\n'.repeat(4000)
const photo = new Blob([Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7919) % 251)])
const files = [
  { path: 'dados.json', data: long },
  { path: 'anotacoes/Convite à festa.md', data: 'Olá' },
  { path: 'vazio.txt', data: '' },
  { path: 'arquivos/foto.bin', data: photo, at: new Date(2026, 11, 27, 10, 30) },
]
const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())

afterEach(() => vi.unstubAllGlobals())

describe('zip', () => {
  it('o que entra sai igual, com o texto comprimido', async () => {
    const zip = await writeZip(files)
    expect(zip.size).toBeLessThan(long.length / 2 + photo.size)
    const entries = await readZip(zip)
    expect(entries.map((entry) => entry.path)).toEqual(files.map((file) => file.path))
    const [data, note, blank, picture] = entries
    expect(await data?.text()).toBe(long)
    expect(await note?.text()).toBe('Olá')
    expect(await blank?.text()).toBe('')
    expect(picture && (await bytes(await picture.blob()))).toEqual(await bytes(photo))
  })

  it('sem compressão no navegador, ainda funciona', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    const [data] = await readZip(await writeZip(files))
    expect(await data?.text()).toBe(long)
  })

  it('recusa o que não é ZIP, o cortado e o danificado', async () => {
    await expect(readZip(new Blob(['uma foto qualquer']))).rejects.toThrow(ZipError)
    const zip = await writeZip(files)
    await expect(readZip(zip.slice(0, zip.size - 40))).rejects.toThrow(ZipError)
    for (const at of [60, zip.size - 70_000]) {
      const broken = await bytes(zip)
      broken[at] = (broken[at] ?? 0) ^ 0xff
      const read = async () => {
        for (const entry of await readZip(new Blob([broken]))) await entry.blob()
      }
      await expect(read()).rejects.toThrow(ZipError)
    }
  })
})
