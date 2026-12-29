import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'

import { flush, getOutboxSnapshot, overlay, queueInsert, queueUpdate, resolveConflict } from './outbox'

const h = vi.hoisted(() => ({ db: undefined as unknown as FakeDb }))

vi.mock('@/lib/supabase', () => ({ getSupabase: () => fakeClient(h.db, {}) }))

const T0 = '2026-12-20T10:00:00.000000+00:00'
const T1 = '2026-12-20T10:05:00.000000+00:00'

type Task = { id: string; title: string; priority: string; updated_at: string }
const tasks = () => (h.db.tables.tasks ?? []) as Task[]
function first(): Task {
  const task = tasks()[0]
  if (!task) throw new Error('nenhuma tarefa no banco')
  return task
}
function onlyConflict() {
  const conflict = getOutboxSnapshot().conflicts[0]
  if (!conflict) throw new Error('nenhum conflito')
  return conflict
}
const drained = () =>
  vi.waitFor(() => expect(getOutboxSnapshot().items.filter((i) => i.status === 'pending')).toHaveLength(0))

/** Registro que este aparelho já buscou do servidor. */
async function seen(task: Task) {
  h.db.tables.tasks = [{ ...task }]
  await overlay('tasks', [{ ...task }])
}

/** Outro aparelho mexeu no registro depois. */
function otherDevice(patch: Partial<Task>) {
  Object.assign(first(), patch, { updated_at: T1 })
}

beforeEach(() => {
  h.db = createFakeDb()
})

describe('fila de sincronização', () => {
  it('sem rede: guarda, devolve a versão local e envia ao voltar, sem duplicar', async () => {
    h.db.networkDown = true
    const row = await queueInsert('tasks', { id: 't1', title: 'Pagar o condomínio' })
    expect(row).toMatchObject({ id: 't1', title: 'Pagar o condomínio' })
    expect(getOutboxSnapshot().items).toMatchObject([{ label: 'Pagar o condomínio', kind: 'insert' }])

    h.db.networkDown = false
    flush()
    await drained()
    flush()
    await drained()
    expect(tasks()).toHaveLength(1)
  })

  it('resposta perdida: a criação repetida não duplica', async () => {
    h.db.tables.tasks = [{ id: 't1', title: 'Já estava lá', updated_at: T0 }]
    const row = await queueInsert('tasks', { id: 't1', title: 'Já estava lá' })
    expect(row).toMatchObject({ id: 't1' })
    expect(tasks()).toHaveLength(1)
  })

  it('resposta da criação perdida: o que mudou depois não some na nova tentativa', async () => {
    h.db.loseResponse = true
    await queueInsert('tasks', { id: 't1', title: 'Rascunho', priority: 'low' })
    expect(tasks()).toHaveLength(1)
    h.db.networkDown = true
    await queueUpdate('tasks', 't1', { title: 'Versão final' })
    await queueUpdate('tasks', 't1', { priority: 'high' })

    h.db.networkDown = false
    flush()
    await drained()
    expect(first()).toMatchObject({ title: 'Versão final', priority: 'high' })
    expect(tasks()).toHaveLength(1)
  })

  it('resposta da edição perdida: editar de novo não vira conflito comigo mesmo', async () => {
    await seen({ id: 't1', title: 'Um', priority: 'low', updated_at: T0 })
    h.db.loseResponse = true
    await queueUpdate('tasks', 't1', { title: 'Dois' })
    expect(first().title).toBe('Dois')
    await queueUpdate('tasks', 't1', { title: 'Três' })
    flush()
    await drained()
    expect(first().title).toBe('Três')
    expect(getOutboxSnapshot().conflicts).toHaveLength(0)
  })

  it('campos diferentes se juntam sozinhos', async () => {
    await seen({ id: 't1', title: 'Revisar proposta', priority: 'low', updated_at: T0 })
    h.db.networkDown = true
    await queueUpdate('tasks', 't1', { title: 'Revisar proposta final' })
    otherDevice({ priority: 'high' })

    h.db.networkDown = false
    flush()
    await drained()
    expect(first()).toMatchObject({ title: 'Revisar proposta final', priority: 'high' })
    expect(getOutboxSnapshot().conflicts).toHaveLength(0)
  })

  it('o mesmo campo pede escolha; a versão descartada vai para o histórico', async () => {
    await seen({ id: 't1', title: 'Revisar proposta', priority: 'low', updated_at: T0 })
    h.db.networkDown = true
    await queueUpdate('tasks', 't1', { title: 'Deste aparelho' })
    otherDevice({ title: 'Do outro aparelho' })

    h.db.networkDown = false
    flush()
    await vi.waitFor(() => expect(getOutboxSnapshot().conflicts).toHaveLength(1))
    const conflict = onlyConflict()
    expect(conflict.fields).toEqual([{ field: 'title', mine: 'Deste aparelho', theirs: 'Do outro aparelho' }])

    await resolveConflict(conflict.id, 'mine')
    await drained()
    expect(first().title).toBe('Deste aparelho')
    await vi.waitFor(() =>
      expect(h.db.tables.activity).toMatchObject([
        {
          entity_type: 'tasks',
          entity_id: 't1',
          data: { choice: 'mine', discarded: { title: 'Do outro aparelho' } },
        },
      ]),
    )
  })

  it('escolher a outra versão mantém o servidor', async () => {
    await seen({ id: 't1', title: 'Revisar proposta', priority: 'low', updated_at: T0 })
    h.db.networkDown = true
    await queueUpdate('tasks', 't1', { title: 'Deste aparelho' })
    otherDevice({ title: 'Do outro aparelho' })
    h.db.networkDown = false
    flush()
    await vi.waitFor(() => expect(getOutboxSnapshot().conflicts).toHaveLength(1))

    await resolveConflict(onlyConflict().id, 'theirs')
    await drained()
    expect(first().title).toBe('Do outro aparelho')
    await vi.waitFor(() =>
      expect(h.db.tables.activity?.[0]).toMatchObject({ data: { discarded: { title: 'Deste aparelho' } } }),
    )
  })

  it('edições seguidas do mesmo registro, offline, viram um envio só', async () => {
    await seen({ id: 't1', title: 'A', priority: 'low', updated_at: T0 })
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await queueUpdate('tasks', 't1', { title: 'AB' })
    await queueUpdate('tasks', 't1', { title: 'ABC' })
    await queueUpdate('tasks', 't1', { priority: 'high' })
    expect(getOutboxSnapshot().items).toHaveLength(1)

    online.mockRestore()
    h.db.calls = []
    flush()
    await drained()
    expect(h.db.calls.filter((c) => c.op === 'update')).toHaveLength(1)
    expect(first()).toMatchObject({ title: 'ABC', priority: 'high' })
  })

  it('com a rede falhando, o que já foi tentado fica e o resto se junta num segundo envio', async () => {
    await seen({ id: 't1', title: 'A', priority: 'low', updated_at: T0 })
    h.db.networkDown = true
    for (const title of ['AB', 'ABC', 'ABCD']) await queueUpdate('tasks', 't1', { title })
    expect(getOutboxSnapshot().items).toHaveLength(2)
    h.db.networkDown = false
    flush()
    await drained()
    expect(first().title).toBe('ABCD')
    expect(getOutboxSnapshot().conflicts).toHaveLength(0)
  })

  it('o servidor recusa: quem chamou recebe o erro para desfazer na tela', async () => {
    await seen({ id: 't1', title: 'A', priority: 'low', updated_at: T0 })
    h.db.failNext.tasks = 'recusado'
    await expect(queueUpdate('tasks', 't1', { title: 'B' })).rejects.toThrow('recusado')
    expect(getOutboxSnapshot().items).toHaveLength(0)
  })

  it('uma busca no meio da sincronização mostra o que ainda está na fila', async () => {
    await seen({ id: 't1', title: 'A', priority: 'low', updated_at: T0 })
    h.db.networkDown = true
    await queueUpdate('tasks', 't1', { title: 'B' })
    await queueInsert('tasks', { id: 't2', title: 'Nova' })
    const rows = await overlay('tasks', [{ id: 't1', title: 'A', priority: 'low', updated_at: T0 }], (p) => ({
      priority: 'medium',
      ...p,
    }))
    expect(rows).toMatchObject([
      { id: 't1', title: 'B' },
      { id: 't2', title: 'Nova', priority: 'medium' },
    ])
  })
})
