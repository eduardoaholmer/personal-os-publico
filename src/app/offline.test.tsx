import { type Session } from '@supabase/supabase-js'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useCaptureStore } from '@/features/capture'
import { usePaletteStore } from '@/features/search'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  online: true,
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  auth: {
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      h.listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: async () => ({ error: null }),
  },
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))

const session = { user: { id: 'u1', email: 'ana@exemplo.test' } } as unknown as Session
const NOW = new Date('2026-12-19T18:00:00Z')
const T0 = '2026-12-10T12:00:00.000Z'

function addTask(patch: Record<string, unknown>) {
  ;(h.db.tables.tasks ??= []).push({
    id: 't1',
    user_id: 'u1',
    workspace_id: 'w1',
    project_id: null,
    milestone_id: null,
    parent_id: null,
    title: 'Revisar proposta',
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    recurrence: null,
    position: 1,
    completed_at: null,
    deleted_at: null,
    created_at: T0,
    updated_at: T0,
    ...patch,
  })
}

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

/** Modo avião: o navegador avisa e todo pedido falha como rede caída. */
function goOffline() {
  h.online = false
  h.db.networkDown = true
  act(() => void window.dispatchEvent(new Event('offline')))
}
function goOnline() {
  h.online = true
  h.db.networkDown = false
  act(() => void window.dispatchEvent(new Event('online')))
}

const noDate = () => screen.getByRole('region', { name: /^Sem data/ })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => h.online)
  h.online = true
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  useCaptureStore.setState({ open: false })
  usePaletteStore.setState({ open: false })
  h.db = createFakeDb()
  h.db.tables.profiles = [
    {
      id: 'u1',
      display_name: 'Ana',
      timezone: 'America/Sao_Paulo',
      week_start: 1,
      preferences: { workspaces_seeded_at: '2026-12-01T00:00:00Z' },
    },
  ]
  h.db.tables.workspaces = [
    {
      id: 'w1',
      user_id: 'u1',
      name: 'Pessoal',
      color: 'cyan',
      icon: 'star',
      position: 1,
      archived_at: null,
      deleted_at: null,
      created_at: T0,
      updated_at: T0,
    },
  ]
  h.db.tables.saved_views = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  onlineManager.setOnline(true)
})

describe('offline e sincronização', () => {
  it('sem internet: a captura fica no aparelho, aparece na fila e sobe ao voltar, sem duplicar', async () => {
    const user = userEvent.setup()
    signedInAt('/tarefas')
    await screen.findByRole('heading', { level: 1, name: 'Tarefas' })

    goOffline()
    const banner = screen.getByRole('region', { name: 'Sincronização' })
    expect(within(banner).getByText('Você está offline.')).toBeInTheDocument()
    expect(within(banner).getByText('Nada na fila')).toBeInTheDocument()

    await user.keyboard('c')
    const dialog = screen.getByRole('dialog', { name: 'Captura rápida' })
    expect(within(dialog).getByText(/Fica salvo neste aparelho/)).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox'), 'Comprar presente{Enter}')

    expect(await screen.findByText('Salvo no aparelho.')).toBeInTheDocument()
    expect(within(noDate()).getByText('Comprar presente')).toBeInTheDocument()
    await user.click(within(banner).getByRole('button', { name: /1 na fila/ }))
    expect(within(banner).getByText('Tarefa nova')).toBeInTheDocument()
    expect(within(banner).getByText('Na fila')).toBeInTheDocument()
    expect(screen.getAllByText('Offline · 1 pendente').length).toBeGreaterThan(0)
    expect(h.db.tables.tasks ?? []).toHaveLength(0)

    goOnline()
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(1))
    expect(h.db.tables.tasks?.[0]).toMatchObject({ title: 'Comprar presente', workspace_id: 'w1' })
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Sincronização' })).not.toBeInTheDocument(),
    )
    expect(screen.getAllByText('Tudo sincronizado').length).toBeGreaterThan(0)
    expect(within(noDate()).getAllByText('Comprar presente')).toHaveLength(1)
  })

  it('o mesmo campo mudou em outro aparelho: pede escolha e guarda a versão descartada', async () => {
    const user = userEvent.setup()
    addTask({})
    signedInAt('/tarefas')
    const checkbox = await screen.findByRole('checkbox', { name: /Revisar proposta/ })

    goOffline()
    await user.click(checkbox)
    // Enquanto isso, no celular, a mesma tarefa foi para "Fazendo".
    Object.assign(h.db.tables.tasks?.[0] ?? {}, { status: 'doing', updated_at: '2026-12-19T18:01:00.000Z' })

    goOnline()
    const dialog = await screen.findByRole('dialog', { name: 'Esta tarefa mudou em dois aparelhos' })
    // Status e data de conclusão andam juntos (regra do banco): viram uma escolha só.
    expect(within(dialog).getByText('Revisar proposta · campos Status, Conclusão')).toBeInTheDocument()
    expect(within(dialog).getByText('Feita')).toBeInTheDocument()
    expect(within(dialog).getByText('Em andamento')).toBeInTheDocument()
    expect(h.db.tables.tasks?.[0]).toMatchObject({ status: 'doing', completed_at: null })

    await user.click(within(dialog).getByRole('button', { name: 'Usar a do outro aparelho' }))
    await waitFor(() =>
      expect(h.db.tables.activity).toMatchObject([
        {
          entity_type: 'tasks',
          entity_id: 't1',
          data: {
            choice: 'theirs',
            discarded: { status: 'done' },
            kept: { status: 'doing', completed_at: null },
          },
        },
      ]),
    )
    expect(h.db.tables.tasks?.[0]?.status).toBe('doing')
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Esta tarefa mudou em dois aparelhos' }),
      ).not.toBeInTheDocument(),
    )
  })
})
