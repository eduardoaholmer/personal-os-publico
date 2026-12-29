import { type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWorkspaceFilterStore } from '@/features/workspaces'
import { zonedToUtc } from '@/lib/dates'
import { addEvent, addTask, CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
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

const hoje = (hhmm: string) => zonedToUtc('2026-12-21', hhmm, 'America/Sao_Paulo').toISOString()

const agora = () => screen.findByRole('region', { name: 'Agora' })

describe('o dia no dashboard', () => {
  it('"Seu dia" mostra os itens em ordem; o que passou fica recolhido e a atrasada à vista', async () => {
    const user = userEvent.setup()
    addEvent(h.db, { title: 'Dentista', starts_at: hoje('14:00'), ends_at: hoje('15:00') })
    addEvent(h.db, { title: 'Corrida', starts_at: hoje('06:30'), ends_at: hoje('07:30') })
    addTask(h.db, { title: 'Ligar para o banco', due_at: hoje('10:30'), has_time: true })
    addTask(h.db, { title: 'Pagar o aluguel', due_at: hoje('08:00'), has_time: true })
    addTask(h.db, { title: 'Enviar relatório', due_at: hoje('00:00'), has_time: false })
    signedInAt('/')

    const now = await agora()
    const past = await within(now).findByRole('button', { name: 'Ver o que já passou' })
    const rows = () =>
      within(within(now).getByRole('list'))
        .getAllByRole('button')
        .map((b) => b.textContent)
    expect(rows()).toEqual([
      expect.stringMatching(/^! atrasada, 8:00Pagar o aluguel/),
      expect.stringMatching(/^10:30Ligar para o banco/),
      expect.stringMatching(/^14:00Dentista/),
      'Ver o que já passou',
    ])
    expect(now).toHaveTextContent('ainda 2 coisas com hora')
    await user.click(past)
    expect(rows()[0]).toMatch(/^6:30Corrida/)
    expect(rows().at(-1)).toBe('Esconder o que passou')
  })

  it('conta quanto falta para o próximo evento e abre o evento', async () => {
    const dentista = addEvent(h.db, {
      title: 'Dentista',
      starts_at: hoje('10:00'),
      ends_at: hoje('11:00'),
      location: 'Clínica',
    })
    addTask(h.db, { title: 'Ligar para o banco', due_at: hoje('16:00'), has_time: true })
    const user = userEvent.setup()
    const { router } = signedInAt('/')

    const now = await agora()
    expect(await within(now).findByText('A seguir, em 1h')).toBeInTheDocument()
    expect(now).toHaveTextContent('Clínica · 10:00 às 11:00')
    expect(within(now).queryByRole('button', { name: 'Concluir' })).not.toBeInTheDocument()
    await user.click(within(now).getByRole('button', { name: 'Abrir' }))
    expect(router.state.location.pathname).toBe('/agenda')
    expect(router.state.location.search).toBe(`?evento=${String(dentista.id)}`)
  })

  it('dentro do evento, conta quanto falta para acabar', async () => {
    addEvent(h.db, { title: 'Reunião', starts_at: hoje('08:30'), ends_at: hoje('09:40') })
    signedInAt('/')
    expect(await within(await agora()).findByText('Agora. Faltam 40 min para acabar')).toBeInTheDocument()
  })

  it('tarefa com hora: "Concluir" ali mesmo, e o dia passa para o que vem depois', async () => {
    const user = userEvent.setup()
    addTask(h.db, { title: 'Ligar para o banco', due_at: hoje('09:30'), has_time: true })
    signedInAt('/')
    const now = await agora()
    expect(await within(now).findByText('A seguir, em 30 min')).toBeInTheDocument()
    expect(now).toHaveTextContent('0 de 1feitos hoje')
    await user.click(within(now).getByRole('button', { name: 'Concluir' }))
    expect(await within(now).findByText('Tudo feito por hoje.')).toBeInTheDocument()
    expect(now).toHaveTextContent('1 tarefa.')
    expect(within(now).getByRole('link', { name: 'Ver amanhã' })).toHaveAttribute(
      'href',
      '/agenda?dia=2026-12-22',
    )
  })

  it('sem mais nada com hora, diz o que ainda está aberto', async () => {
    addTask(h.db, { title: 'Enviar relatório', due_at: hoje('00:00'), has_time: false })
    addEvent(h.db, { title: 'Corrida', starts_at: hoje('06:30'), ends_at: hoje('07:30') })
    signedInAt('/')
    const now = await agora()
    expect(await within(now).findByText('Nada mais com hora hoje.')).toBeInTheDocument()
    expect(now).toHaveTextContent('Ainda em aberto: 1 tarefa.')
  })

  it('evento do Google entra no dia e abre no Google Agenda', async () => {
    h.db.rpc.google_calendar_status = () => ({ connected: true, email: 'ana@gmail.test', status: 'ok' })
    h.db.functions['google-calendar'] = (body) =>
      (body as { action: string }).action === 'calendars'
        ? { calendars: [{ id: 'fam', name: 'Família', color: '#9fe1e7', primary: false, writable: true }] }
        : {
            partial: false,
            events: [
              {
                id: 'g1',
                calendarId: 'fam',
                title: 'Reunião da escola',
                allDay: false,
                start: hoje('11:00'),
                end: hoje('12:00'),
                location: '',
                color: '#9fe1e7',
                htmlLink: 'https://www.google.com/calendar/event?eid=g1',
              },
            ],
          }
    const user = userEvent.setup()
    signedInAt('/')

    const now = await agora()
    expect(await within(now).findByRole('link', { name: 'Abrir no Google Agenda' })).toHaveAttribute(
      'href',
      'https://www.google.com/calendar/event?eid=g1',
    )
    await user.click(within(now).getByRole('button', { name: /^11:00\s*Reunião da escola/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Reunião da escola')
    // Pede hoje e amanhã: o fim do dia mostra o que vem depois.
    const calls = h.db.calls.filter((c) => c.table === 'fn:google-calendar').map((c) => c.payload)
    expect(calls).toContainEqual({
      action: 'events',
      from: '2026-12-21T03:00:00.000Z',
      to: '2026-12-23T03:00:00.000Z',
    })
  })

  it('dia todo aparece ao lado do título, com o caminho para o calendário', async () => {
    addEvent(h.db, { title: 'Feriado', all_day: true, starts_on: '2026-12-21', ends_on: '2026-12-21' })
    addTask(h.db, { title: 'Enviar relatório', due_at: hoje('00:00'), has_time: false })
    signedInAt('/')
    expect(await within(await agora()).findByRole('link', { name: 'Dia todo: Feriado' })).toHaveAttribute(
      'href',
      '/agenda',
    )
  })

  it('erro ao carregar eventos oferece tentar de novo', async () => {
    h.db.failNext.events = 'falhou'
    signedInAt('/')
    const now = await agora()
    expect(await within(now).findByText('Não deu para carregar o seu dia')).toBeInTheDocument()
    expect(within(now).getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})
