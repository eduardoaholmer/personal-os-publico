import { beforeEach, expect, it, vi } from 'vitest'

import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'

import { getOutboxSnapshot, overlay, queueInsert, queueUpdate } from './outbox'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  /** Tudo o que já foi gravado no aparelho, mesmo que depois tenha sido apagado. */
  disk: [] as string[],
}))

vi.mock('@/lib/supabase', () => ({ getSupabase: () => fakeClient(h.db, {}) }))
vi.mock('@/lib/db', () => {
  const table = {
    put: (row: unknown) => Promise.resolve(void h.disk.push(JSON.stringify(row))),
    bulkPut: (rows: unknown) => Promise.resolve(void h.disk.push(JSON.stringify(rows))),
    delete: () => Promise.resolve(),
    toArray: () => Promise.resolve([]),
    orderBy: () => ({ toArray: () => Promise.resolve([]) }),
  }
  return { localDb: { outbox: table, shadows: table, kv: table } }
})

const entry = {
  id: 'l1',
  description: 'Mercado',
  amount_cents: 8240,
  updated_at: '2026-12-22T10:00:00+00:00',
}

beforeEach(() => {
  h.db = createFakeDb()
  h.disk = []
})

it('Finanças: ler e editar não deixam valor no aparelho', async () => {
  h.db.tables.finance_entries = [{ ...entry }]
  await overlay('finance_entries', [{ ...entry }])
  await queueUpdate('finance_entries', 'l1', { amount_cents: 9990 })
  expect(h.db.tables.finance_entries[0]).toMatchObject({ amount_cents: 9990 })
  expect(h.disk.join()).not.toMatch(/8240|9990/)
})

it('Finanças: o lançamento novo espera na fila do aparelho', async () => {
  h.db.networkDown = true
  await queueInsert('finance_entries', { ...entry })
  expect(getOutboxSnapshot().items).toHaveLength(1)
  expect(h.disk.join()).toMatch(/8240/)
})

it('o resto do app continua guardado para abrir sem internet', async () => {
  await overlay('tasks', [{ id: 't1', title: 'Pagar o condomínio', updated_at: entry.updated_at }])
  await vi.waitFor(() => expect(h.disk.join()).toMatch(/Pagar o condomínio/))
})
