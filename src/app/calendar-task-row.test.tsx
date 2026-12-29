import { type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addTask, CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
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

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(CAL_NOW)
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
})

afterEach(() => {
  vi.useRealTimers()
})

const TASK_ID = 't1'
type Row = Record<string, unknown>

function setupTask(patch: Row = {}) {
  addTask(h.db, {
    id: TASK_ID,
    title: 'Ligar para o banco',
    due_at: '2026-12-21T15:00:00.000Z',
    has_time: true,
    ...patch,
  })
  h.db.rpc.google_calendar_status = () => ({ connected: true, email: 'ana@gmail.test', status: 'ok' })
  h.db.functions['google-calendar'] = () => ({
    calendars: [{ id: 'fam', name: 'Família', color: '#9fe1e7', primary: false, writable: true }],
  })
  h.db.tables.calendar_links = []
  h.db.rpc.retry_calendar_link = ({ p_id }) => {
    const link = h.db.tables.calendar_links?.find((l) => l.source_id === p_id)
    if (link) Object.assign(link, { status: 'pending', error: null, attempts: 0 })
    return null
  }
}

function link(patch: Row) {
  ;(h.db.tables.calendar_links ??= []).push({
    user_id: 'u1',
    source_type: 'task',
    source_id: TASK_ID,
    google_calendar_id: null,
    google_event_id: null,
    status: 'pending',
    error: null,
    attempts: 0,
    next_attempt_at: null,
    synced_at: null,
    created_at: '2026-12-21T12:00:00Z',
    updated_at: '2026-12-21T12:00:00Z',
    ...patch,
  })
}

async function openRow() {
  signedInAt(`/tarefas?tarefa=${TASK_ID}`)
  return screen.findByRole('group', { name: 'Na agenda' })
}

describe('linha "Na agenda"', () => {
  it('fora da agenda: "Pôr na agenda" liga a exceção da tarefa', async () => {
    setupTask()
    const user = userEvent.setup()
    const row = await openRow()
    await user.click(within(row).getByRole('button', { name: 'Pôr na agenda' }))
    await vi.waitFor(() => expect(h.db.tables.tasks?.[0]?.calendar).toBe('on'))
    expect(within(row).getByText('Enviando para a agenda…')).toBeInTheDocument()
  })

  it('na agenda: mostra a agenda, abre no Google e tira da agenda', async () => {
    setupTask({ calendar: 'on' })
    link({ status: 'synced', google_calendar_id: 'fam', google_event_id: 'post1' })
    const user = userEvent.setup()
    const row = await openRow()
    expect(await within(row).findByText('✓ Na agenda Família')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Abrir no Google' })).toHaveAttribute(
      'href',
      `https://www.google.com/calendar/event?eid=${btoa('post1 fam').replace(/=+$/, '')}`,
    )
    await user.click(within(row).getByRole('button', { name: 'Tirar da agenda' }))
    await vi.waitFor(() => expect(h.db.tables.tasks?.[0]?.calendar).toBe('off'))
  })

  it('tirar e pôr de novo não mostra o estado antigo', async () => {
    setupTask({ calendar: 'on' })
    link({ status: 'synced', google_calendar_id: 'fam', google_event_id: 'post1' })
    const user = userEvent.setup()
    const row = await openRow()
    await user.click(await within(row).findByRole('button', { name: 'Tirar da agenda' }))
    await user.click(await within(row).findByRole('button', { name: 'Pôr na agenda' }))
    expect(await within(row).findByText('Enviando para a agenda…')).toBeInTheDocument()
  })

  it('erro: explica e tenta de novo', async () => {
    setupTask({ calendar: 'on' })
    link({ status: 'error', error: 'Sem permissão para escrever nessa agenda', attempts: 8 })
    const user = userEvent.setup()
    const row = await openRow()
    expect(
      await within(row).findByText('! Não foi para a agenda: Sem permissão para escrever nessa agenda'),
    ).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Tentar de novo' }))
    await vi.waitFor(() =>
      expect(h.db.calls).toContainEqual(
        expect.objectContaining({
          table: 'rpc:retry_calendar_link',
          payload: { p_type: 'task', p_id: TASK_ID },
        }),
      ),
    )
  })

  it('apagado no Google: oferece pôr de novo', async () => {
    setupTask({ calendar: 'on' })
    link({ status: 'gone', google_calendar_id: 'fam', google_event_id: 'post1' })
    const row = await openRow()
    expect(await within(row).findByText('Removido no Google')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Pôr na agenda de novo' })).toBeInTheDocument()
  })

  it('sem horário: explica o que falta', async () => {
    setupTask({ due_at: '2026-12-21T00:00:00.000Z', has_time: false })
    const row = await openRow()
    expect(within(row).getByText('Defina um horário para pôr na agenda')).toBeInTheDocument()
  })

  it('sem Google conectado, a linha não aparece', async () => {
    setupTask()
    h.db.rpc.google_calendar_status = () => ({ connected: false, email: null, status: null })
    signedInAt(`/tarefas?tarefa=${TASK_ID}`)
    expect(await screen.findByDisplayValue('Ligar para o banco')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Na agenda' })).not.toBeInTheDocument()
  })
})
