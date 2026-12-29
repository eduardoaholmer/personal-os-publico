import { type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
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
  h.db = createFakeDb()
  seedCalendar(h.db)
})

afterEach(() => {
  vi.useRealTimers()
})

const CALENDARS = [
  { id: 'ana@gmail.test', name: 'ana@gmail.test', color: '#4285f4', primary: true, writable: true },
  { id: 'fam', name: 'Família', color: '#9fe1e7', primary: false, writable: true },
  { id: 'trab', name: 'Trabalho', color: '#f6bf26', primary: false, writable: false },
]
const EVENTS = [
  {
    id: 'g1',
    calendarId: 'fam',
    title: 'Consulta',
    allDay: false,
    start: '2026-12-21T18:00:00.000Z',
    end: '2026-12-21T19:00:00.000Z',
    location: 'Clínica',
    color: '#9fe1e7',
    htmlLink: 'https://www.google.com/calendar/event?eid=g1',
  },
  {
    id: 'g2',
    calendarId: 'trab',
    title: 'Reunião do trabalho',
    allDay: false,
    start: '2026-12-21T19:30:00.000Z',
    end: '2026-12-21T20:30:00.000Z',
    location: '',
    color: '#f6bf26',
    htmlLink: '',
  },
]

function connected(
  reply: (body: { action: string }) => unknown = (body) =>
    body.action === 'calendars' ? { calendars: CALENDARS } : { events: EVENTS, partial: false },
) {
  h.db.rpc.google_calendar_status = () => ({ connected: true, email: 'ana@gmail.test', status: 'ok' })
  h.db.functions['google-calendar'] = (body) => reply(body as { action: string })
  h.db.rpc.merge_profile_preferences = ({ patch }) => {
    const row = h.db.tables.profiles?.[0] as { preferences: Record<string, unknown> }
    row.preferences = { ...row.preferences, ...(patch as Record<string, unknown>) }
    return { ...row }
  }
}

describe('Google Agenda no calendário', () => {
  it('mostra os eventos do Google no dia e abre os detalhes', async () => {
    connected()
    const user = userEvent.setup()
    signedInAt('/agenda')

    await user.click(
      await screen.findByRole('button', { name: 'Google: Consulta 15:00 Até 16:00 · Clínica · Google' }),
    )
    const details = screen.getByRole('dialog', { name: 'Google Agenda' })
    expect(within(details).getByText('Consulta')).toBeInTheDocument()
    expect(within(details).getByText('Agenda Família')).toBeInTheDocument()
    expect(within(details).getByRole('link', { name: 'Abrir no Google' })).toHaveAttribute(
      'href',
      'https://www.google.com/calendar/event?eid=g1',
    )
    const call = h.db.calls.find((c) => c.table === 'fn:google-calendar')
    expect(call?.payload).toEqual({
      action: 'events',
      from: '2026-12-14T03:00:00.000Z',
      to: '2027-01-25T03:00:00.000Z',
    })
  })

  it('agenda escondida nas Preferências some do calendário', async () => {
    connected()
    ;(
      h.db.tables.profiles?.[0] as { preferences: Record<string, unknown> }
    ).preferences.gcal_hidden_calendar_ids = ['trab']
    signedInAt('/agenda')
    expect(
      await screen.findByRole('button', { name: 'Google: Consulta 15:00 Até 16:00 · Clínica · Google' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reunião do trabalho/ })).not.toBeInTheDocument()
  })

  it('com um espaço escolhido no filtro, o Google não aparece', async () => {
    connected()
    useWorkspaceFilterStore.setState({ filter: 'w1' })
    signedInAt('/agenda')
    expect(await screen.findByText('Contando só Pessoal.')).toBeInTheDocument()
    expect(h.db.calls.some((c) => c.table === 'fn:google-calendar')).toBe(false)
  })

  it('token recusado pede para conectar de novo', async () => {
    connected(() => ({ error: 'reconnect' }))
    signedInAt('/agenda')
    expect(await screen.findByText('! O Google Agenda desconectou')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conectar de novo' })).toHaveAttribute('href', '/preferencias')
    // As horas livres dizem que falta uma parte da conta.
    expect(screen.getByText('Sem contar o Google.')).toBeInTheDocument()
  })

  it('falha ao ler o Google oferece tentar de novo', async () => {
    connected(() => {
      throw new Error('caiu')
    })
    signedInAt('/agenda')
    expect(await screen.findByText('! Não deu para ler o Google Agenda')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})

describe('agendas nas Preferências', () => {
  it('esconde uma agenda e troca onde o app cria eventos', async () => {
    connected()
    const user = userEvent.setup()
    signedInAt('/preferencias')

    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    const shown = await within(section).findByRole('group', { name: 'Mostrar no Personal OS' })
    expect(within(shown).getByRole('checkbox', { name: 'Família' })).toBeChecked()
    await user.click(within(shown).getByRole('checkbox', { name: 'Trabalho' }))
    await vi.waitFor(() =>
      expect(h.db.calls).toContainEqual(
        expect.objectContaining({
          table: 'rpc:merge_profile_preferences',
          payload: { patch: { gcal_hidden_calendar_ids: ['trab'] } },
        }),
      ),
    )

    const target = within(section).getByRole('combobox', { name: 'Agenda onde o app cria eventos' })
    expect(
      within(target)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['ana@gmail.test', 'Família'])
    await user.selectOptions(target, 'fam')
    await vi.waitFor(() =>
      expect(h.db.calls).toContainEqual(
        expect.objectContaining({
          table: 'rpc:merge_profile_preferences',
          payload: { patch: { gcal_target_calendar_id: 'fam' } },
        }),
      ),
    )
  })

  it('liga "toda tarefa com horário"', async () => {
    connected()
    const user = userEvent.setup()
    signedInAt('/preferencias')
    const section = await screen.findByRole('region', { name: 'Google Agenda' })
    await user.click(
      await within(section).findByRole('switch', { name: 'Pôr toda tarefa com horário na agenda' }),
    )
    await vi.waitFor(() =>
      expect(h.db.calls).toContainEqual(
        expect.objectContaining({
          table: 'rpc:merge_profile_preferences',
          payload: { patch: { gcal_tasks_default: true } },
        }),
      ),
    )
  })
})

describe('o que mudou no Google volta para o app', () => {
  const conflict = (fields: Record<string, unknown>) => ({
    source_type: 'event',
    source_id: 'e-1',
    status: 'synced',
    mirror: { app: { title: 'Reunião' }, google: { title: 'Reunião' }, updated: 'u1' },
    conflict: { at: '2026-12-21T11:00:00.000Z', fields },
  })
  const title = {
    app: { title: 'Reunião geral' },
    google: { title: 'Reunião com o cliente' },
    seen: { app: 'Reunião geral', google: 'Reunião com o cliente' },
  }

  it('quando o servidor trouxe mudanças, os eventos são lidos de novo', async () => {
    connected()
    let pulled = 1
    h.db.functions['google-calendar'] = () => {
      const count = pulled
      pulled = 0
      if (count)
        addEvent(h.db, {
          title: 'Mudado no Google',
          starts_at: '2026-12-21T14:00:00Z',
          ends_at: '2026-12-21T15:00:00Z',
        })
      return { events: [], partial: false, pulled: count }
    }
    signedInAt('/agenda')
    expect(await screen.findByRole('button', { name: /Mudado no Google/ })).toBeInTheDocument()
  })

  it('o mesmo campo mudou nos dois lados: mostra as versões e guarda a escolha', async () => {
    connected()
    const user = userEvent.setup()
    h.db.tables.calendar_links = [conflict({ title })]
    h.db.rpc.resolve_calendar_conflict = () => true
    signedInAt('/agenda')

    const dialog = await screen.findByRole('dialog', { name: 'Este evento mudou aqui e no Google Agenda' })
    expect(within(dialog).getByText('Reunião · campo Título')).toBeInTheDocument()
    expect(within(dialog).getByText('Reunião geral')).toBeInTheDocument()
    expect(within(dialog).getByText('Reunião com o cliente')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Usar a do Google' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(h.db.calls.find((c) => c.table === 'rpc:resolve_calendar_conflict')?.payload).toEqual({
      p_type: 'event',
      p_id: 'e-1',
      p_choice: 'google',
    })
  })

  it('o que o app não sabe guardar não pode ser escolhido, e decidir depois deixa a faixa', async () => {
    connected()
    const user = userEvent.setup()
    h.db.tables.calendar_links = [
      conflict({
        repeat: {
          app: { recurrence: 'FREQ=WEEKLY', recurrence_until: null },
          google: null,
          seen: { app: '', google: '' },
        },
      }),
    ]
    signedInAt('/agenda')
    const dialog = await screen.findByRole('dialog', { name: 'Este evento mudou aqui e no Google Agenda' })
    expect(within(dialog).queryByRole('button', { name: 'Usar a do Google' })).not.toBeInTheDocument()
    expect(within(dialog).getByText(/O app não sabe guardar o que está no Google/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Decidir depois' }))
    const banner = await screen.findByRole('region', { name: 'Sincronização' })
    await user.click(within(banner).getByRole('button', { name: 'Revisar' }))
    expect(await screen.findByRole('dialog', { name: /mudou aqui e no Google/ })).toBeInTheDocument()
  })

  it('se a escolha não for guardada, a janela continua aberta', async () => {
    connected()
    const user = userEvent.setup()
    h.db.tables.calendar_links = [conflict({ title })]
    signedInAt('/agenda')
    const dialog = await screen.findByRole('dialog', { name: 'Este evento mudou aqui e no Google Agenda' })
    await user.click(within(dialog).getByRole('button', { name: 'Manter a do app' }))
    expect(await screen.findByText('Não deu para guardar a escolha')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Manter a do app' })).toBeEnabled()
  })
})
