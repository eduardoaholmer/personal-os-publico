import { expect, it, vi } from 'vitest'

import { fetchAll } from './fetch-all'

const table = (size: number) =>
  vi.fn(async (from: number, to: number) => ({
    data: Array.from({ length: size }, (_, i) => i).slice(from, to + 1),
    error: null,
  }))

it('junta as páginas até a última', async () => {
  const page = table(2300)
  const rows = await fetchAll(page)
  expect(rows).toHaveLength(2300)
  expect(new Set(rows).size).toBe(2300)
  expect(page).toHaveBeenCalledTimes(3)
})

it('para com uma página cheia seguida de uma vazia e repassa o erro', async () => {
  const page = table(1000)
  expect(await fetchAll(page)).toHaveLength(1000)
  expect(page).toHaveBeenCalledTimes(2)
  await expect(fetchAll(async () => ({ data: null, error: new Error('caiu') }))).rejects.toThrow('caiu')
})
