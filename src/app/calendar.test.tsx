import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, addMilestone, addTask, CAL_NOW, seedCalendar } from '@/test/calendar-fixtures'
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

const at = (day: number, hour: string) => new Date(`2026-12-${day}T${hour}:00-03:00`).toISOString()

describe('calendário no celular', () => {
  it('conta quanto sobra hoje e mostra o dia em ordem, com os vãos', async () => {
    addEvent(h.db, {
      title: 'Dentista',
      starts_at: at(21, '10:00'),
      ends_at: at(21, '11:00'),
      location: 'Centro',
    })
    addTask(h.db, { title: 'Ligar para o banco', due_at: at(21, '09:30'), has_time: true })
    addTask(h.db, { title: 'Pagar fatura', due_at: '2026-12-21T00:00:00.000Z' })
    addMilestone(h.db, { name: 'Entrega do site', due_on: '2026-12-21' })
    signedInAt('/agenda')

    expect(await screen.findByRole('heading', { level: 1, name: 'Hoje seg, 21 dez' })).toBeInTheDocument()
    // Das 9h às 22h são 13 horas; saem a hora do dentista e a meia hora da tarefa.
    const free = await screen.findByRole('region', { name: 'Horas livres' })
    await waitFor(() => expect(free).toHaveTextContent('11h30 livres hoje, até as 22h'))
    expect(free).toHaveTextContent('Ligar para o banco em 30 min.')

    const day = screen.getByRole('region', { name: 'Agenda do dia' })
    const names = [
      'Marco: Entrega do site',
      'Prazo: Pagar fatura',
      '30 min livres às 9:00. Marcar algo',
      'Tarefa: Ligar para o banco 9:30',
      'Evento: Dentista 10:00 Até 11:00 · Centro',
      '11h livres às 11:00. Marcar algo',
    ]
    const buttons = within(day).getAllByRole('button')
    expect(buttons).toHaveLength(names.length)
    names.forEach((name, i) => expect(buttons[i]).toHaveAccessibleName(name))
  })

  it('troca o dia pela faixa e volta para hoje', async () => {
    addEvent(h.db, { title: 'Aula', starts_at: at(22, '19:00'), ends_at: at(22, '20:00') })
    const user = userEvent.setup()
    const { router } = signedInAt('/agenda')

    expect(screen.queryByRole('button', { name: 'Hoje' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Terça, 22 de dezembro: ter 22 1h marcada' }))
    expect(router.state.location.search).toBe('?dia=2026-12-22')
    expect(screen.getByRole('button', { name: 'Evento: Aula 19:00 Até 20:00' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Horas livres' })).toHaveTextContent('13h livres amanhã')

    await user.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(router.state.location.search).toBe('')
  })

  it('a primeira vez convida a trazer o Google ou criar um evento', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/agenda')
    const first = await screen.findByRole('region', { name: 'Primeiro evento' })
    await user.click(within(first).getByRole('button', { name: 'Conectar o Google Agenda' }))
    expect(router.state.location.pathname).toBe('/preferencias')
  })

  it('"Para encaixar" traz as atrasadas antes das sem data e dá um horário a elas', async () => {
    addTask(h.db, { title: 'Escolher a cor' })
    addTask(h.db, { id: 'late', title: 'Devolver os livros', due_at: '2026-12-18T00:00:00.000Z' })
    addTask(h.db, { title: 'Só amanhã', due_at: '2026-12-22T00:00:00.000Z' })
    const user = userEvent.setup()
    signedInAt('/agenda')

    const tray = await screen.findByRole('region', { name: 'Para encaixar' })
    const names = within(tray)
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(names).toEqual(['Devolver os livros! Atrasada', 'Escolher a corEncaixar'])

    await user.click(within(tray).getByRole('button', { name: /Devolver os livros/ }))
    const card = screen.getByRole('dialog', { name: 'Tarefa, Pessoal' })
    expect(card).toHaveTextContent('! Atrasada, era para sexta, 18')
    await user.click(within(card).getByRole('button', { name: 'Hoje, 9:00' }))

    expect(await screen.findByText('Foi para hoje, 9:00')).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.tasks?.find((t) => t.id === 'late')).toMatchObject({
        due_at: '2026-12-21T12:00:00.000Z',
        has_time: true,
      }),
    )
    expect(within(tray).queryByText('Devolver os livros')).not.toBeInTheDocument()
  })

  it('da agenda se conclui a tarefa e se chega aos detalhes dela', async () => {
    addTask(h.db, { id: 'tb', title: 'Ligar para o banco', due_at: at(21, '09:30'), has_time: true })
    const user = userEvent.setup()
    signedInAt('/agenda')

    await user.click(await screen.findByRole('button', { name: 'Tarefa: Ligar para o banco 9:30' }))
    await user.click(screen.getByRole('button', { name: 'Ver detalhes' }))
    expect(screen.getByRole('dialog', { name: 'Detalhes da tarefa' })).toHaveAttribute('open')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Ligar para o banco' }))
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.completed_at).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Tarefa feita: Ligar para o banco 9:30' })).toBeInTheDocument()
  })

  it('enquanto carrega, não diz que não há nada', async () => {
    signedInAt('/agenda')
    const loading = await screen.findByRole('group', { name: 'Carregando agenda' })
    expect(loading).toHaveAttribute('aria-busy', 'true')
    expect(loading).not.toHaveTextContent(/nada/i)
  })

  it('erro ao carregar oferece tentar de novo', async () => {
    h.db.failNext.events = 'falhou'
    signedInAt('/agenda')
    expect(await screen.findByText('Não deu para carregar a agenda')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('Preferências guardam o começo e o fim do dia', async () => {
    h.db.rpc.merge_profile_preferences = ({ patch }) => {
      const row = h.db.tables.profiles?.[0] as { preferences: Record<string, unknown> }
      row.preferences = { ...row.preferences, ...(patch as Record<string, unknown>) }
      return { ...row }
    }
    const user = userEvent.setup()
    signedInAt('/preferencias')
    const section = await screen.findByRole('region', { name: 'Horas livres' })
    await waitFor(() => expect(within(section).getByLabelText('Fim do dia')).toBeEnabled())
    expect(within(section).getByLabelText('Começo do dia')).toHaveValue('480')
    await user.selectOptions(within(section).getByLabelText('Fim do dia'), '18:00')
    await waitFor(() =>
      expect(h.db.calls).toContainEqual(
        expect.objectContaining({
          table: 'rpc:merge_profile_preferences',
          payload: { patch: { day_window: { start: 480, end: 1080 } } },
        }),
      ),
    )
    // O dia não acaba antes de começar.
    expect(
      within(within(section).getByLabelText('Começo do dia')).queryByRole('option', { name: '17:30' }),
    ).not.toBeInTheDocument()
  })

  it('um endereço com data que não existe abre hoje', async () => {
    signedInAt('/agenda?dia=2026-13-45')
    expect(await screen.findByRole('heading', { level: 1, name: 'Hoje seg, 21 dez' })).toBeInTheDocument()
  })
})
