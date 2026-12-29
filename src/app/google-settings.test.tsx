import { type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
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

const nav = vi.hoisted(() => ({ goTo: vi.fn() }))
vi.mock('@/lib/browser', () => nav)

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
  nav.goTo.mockReset()
  h.db = createFakeDb()
  seedCalendar(h.db)
})

afterEach(() => {
  vi.useRealTimers()
})

const status = (value: { connected: boolean; email: string | null; status: 'ok' | 'revoked' | null }) => {
  h.db.rpc.google_calendar_status = () => value
}

describe('Google Agenda nas Preferências', () => {
  it('sem conexão, explica e leva ao Google', async () => {
    h.db.functions['google-oauth/start'] = () => ({ url: 'https://accounts.google.test/auth?state=x' })
    const user = userEvent.setup()
    signedInAt('/preferencias')

    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    expect(await within(section).findByText(/Veja seus eventos do Google aqui/)).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Conectar Google Agenda' }))

    await vi.waitFor(() => expect(nav.goTo).toHaveBeenCalledWith('https://accounts.google.test/auth?state=x'))
    const call = h.db.calls.find((c) => c.table === 'fn:google-oauth/start')
    expect(call?.payload).toEqual({ returnTo: `${window.location.origin}/preferencias` })
  })

  it('conectado, mostra a conta e desconecta', async () => {
    status({ connected: true, email: 'ana@gmail.test', status: 'ok' })
    h.db.functions['google-calendar'] = () => ({ calendars: [] })
    h.db.functions['google-oauth/disconnect'] = () => {
      status({ connected: false, email: null, status: null })
      return { ok: true }
    }
    const user = userEvent.setup()
    signedInAt('/preferencias')

    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    expect(await within(section).findByText('✓ Conectado como ana@gmail.test')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Desconectar' }))

    expect(await within(section).findByRole('button', { name: 'Conectar Google Agenda' })).toBeInTheDocument()
    expect(screen.getByText('Google Agenda desconectado')).toBeInTheDocument()
  })

  it('token recusado pelo Google pede para conectar de novo', async () => {
    status({ connected: true, email: 'ana@gmail.test', status: 'revoked' })
    signedInAt('/preferencias')
    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    expect(await within(section).findByText('! O Google Agenda desconectou')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Conectar de novo' })).toBeInTheDocument()
  })

  it('mostra a resposta da volta do Google e limpa o endereço', async () => {
    const { router } = signedInAt('/preferencias?google=erro&motivo=negado')
    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    expect(within(section).getByRole('status')).toHaveTextContent('Você não autorizou o acesso. Nada mudou.')
    await vi.waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('erro ao ler a conexão oferece tentar de novo', async () => {
    h.db.rpc.google_calendar_status = () => {
      throw new Error('caiu')
    }
    signedInAt('/preferencias')
    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    expect(await within(section).findByText('Não deu para ver a conexão com o Google')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})
