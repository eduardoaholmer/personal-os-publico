import { beforeEach, describe, expect, it, vi } from 'vitest'

import { flush, getOutboxSnapshot, overlay, resolveConflict } from '@/lib/sync/outbox'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'

import { fetchEvents, insertEvent, patchEvent } from './api'

const h = vi.hoisted(() => ({ db: undefined as unknown as FakeDb }))

vi.mock('@/lib/supabase', () => ({ getSupabase: () => fakeClient(h.db, {}) }))

const T0 = '2026-12-20T10:00:00.000000+00:00'
const T1 = '2026-12-20T10:05:00.000000+00:00'
type Row = Record<string, unknown>

const events = () => (h.db.tables.events ?? []) as Row[]
function first(): Row {
  const row = events()[0]
  if (!row) throw new Error('nenhum evento no banco')
  return row
}
function onlyConflict() {
  const conflict = getOutboxSnapshot().conflicts[0]
  if (!conflict) throw new Error('nenhum conflito')
  return conflict
}
const drained = () =>
  vi.waitFor(() => expect(getOutboxSnapshot().items.filter((i) => i.status === 'pending')).toHaveLength(0))

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

beforeEach(() => {
  h.db = createFakeDb()
})

describe('eventos pela fila', () => {
  it('sem rede: cria, edita e apaga, e envia na ordem quando volta', async () => {
    h.db.networkDown = true
    const created = await insertEvent({
      id: 'e1',
      workspace_id: 'w1',
      title: 'Dentista',
      all_day: false,
      starts_at: '2026-12-21T13:00:00.000Z',
      ends_at: '2026-12-21T14:00:00.000Z',
    })
    expect(created).toMatchObject({ id: 'e1', title: 'Dentista', location: '', notes: '', deleted_at: null })
    await insertEvent({
      id: 'e2',
      workspace_id: 'w1',
      title: 'Feriado',
      all_day: true,
      starts_on: '2026-12-25',
      ends_on: '2026-12-25',
    })
    await patchEvent('e1', { title: 'Dentista (retorno)' })
    await patchEvent('e1', { deleted_at: '2026-12-20T12:00:00.000Z' })
    // Edições seguidas do mesmo evento viram um envio só, depois das criações.
    expect(getOutboxSnapshot().items.map((i) => i.kind)).toEqual(['insert', 'insert', 'update'])

    h.db.networkDown = false
    flush()
    await drained()
    expect(first()).toMatchObject({ title: 'Dentista (retorno)', deleted_at: '2026-12-20T12:00:00.000Z' })
    const writes = h.db.calls.filter((c) => c.table === 'events' && c.op !== 'select').map((c) => c.op)
    expect(writes.slice(-3)).toEqual(['insert', 'insert', 'update'])
  })

  it('o mesmo campo mudado em dois aparelhos pede escolha', async () => {
    const base = {
      id: 'e1',
      user_id: 'u1',
      workspace_id: 'w1',
      title: 'Reunião',
      all_day: false,
      starts_at: '2026-12-21T13:00:00.000Z',
      ends_at: '2026-12-21T14:00:00.000Z',
      starts_on: null,
      ends_on: null,
      location: '',
      notes: '',
      deleted_at: null,
      created_at: T0,
      updated_at: T0,
    }
    h.db.tables.events = [{ ...base }]
    await overlay('events', [{ ...base }])
    h.db.networkDown = true
    await patchEvent('e1', { location: 'Sala 2' })
    Object.assign(first(), { location: 'Sala 5', updated_at: T1 })

    h.db.networkDown = false
    flush()
    await vi.waitFor(() => expect(getOutboxSnapshot().conflicts).toHaveLength(1))
    expect(onlyConflict().fields).toEqual([{ field: 'location', mine: 'Sala 2', theirs: 'Sala 5' }])

    await resolveConflict(onlyConflict().id, 'mine')
    await drained()
    expect(first().location).toBe('Sala 2')
  })

  it('busca os eventos vivos, com hora e de dia inteiro', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const timed = { all_day: false, starts_on: null, ends_on: null }
    h.db.tables.events = [
      { id: 'a', title: 'Com hora', ...timed, starts_at: inHours(1), ends_at: inHours(2), deleted_at: null },
      {
        id: 'b',
        title: 'Dia inteiro',
        all_day: true,
        starts_at: null,
        ends_at: null,
        starts_on: today,
        ends_on: today,
        deleted_at: null,
      },
      {
        id: 'c',
        title: 'Na lixeira',
        ...timed,
        starts_at: inHours(1),
        ends_at: inHours(2),
        deleted_at: inHours(0),
      },
    ]
    const list = await fetchEvents()
    expect(list.map((e) => e.id).sort()).toEqual(['a', 'b'])
  })
})
