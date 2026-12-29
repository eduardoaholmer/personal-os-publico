import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, addMilestone, addTask, CAL_NOW, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

let restoreScreen: () => void

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(CAL_NOW)
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  h.db = createFakeDb()
  seedCalendar(h.db)
  restoreScreen = wideScreen()
})

afterEach(() => {
  restoreScreen()
  vi.useRealTimers()
})

const at = (day: number, hour: string) => new Date(`2026-12-${day}T${hour}:00-03:00`).toISOString()

describe('calendário no computador', () => {
  it('mostra a semana com horas por espaço, prazos e o que bate', async () => {
    addEvent(h.db, { title: 'Dentista', starts_at: at(21, '10:00'), ends_at: at(21, '11:00') })
    addEvent(h.db, {
      title: 'Reunião',
      workspace_id: 'w2',
      starts_at: at(21, '10:30'),
      ends_at: at(21, '12:00'),
    })
    addTask(h.db, { title: 'Ligar para o banco', due_at: at(23, '14:00'), has_time: true })
    addMilestone(h.db, { name: 'Entrega do site', due_on: '2026-12-24' })
    for (const letter of ['A', 'B', 'C', 'D'])
      addTask(h.db, { title: `Prazo ${letter}`, due_at: '2026-12-22T00:00:00.000Z' })
    const user = userEvent.setup()
    const { router } = signedInAt('/agenda')

    expect(await screen.findByRole('heading', { level: 1, name: '21 a 27 dezembro' })).toBeInTheDocument()
    const week = await screen.findByRole('region', { name: 'Semana' })
    expect(
      await within(week).findByRole('button', {
        name: 'Evento: Dentista ! Bate com Reunião 10:00 a 11:00',
      }),
    ).toBeInTheDocument()
    expect(within(week).getByRole('button', { name: 'Tarefa: Ligar para o banco 14:00' })).toBeInTheDocument()
    expect(within(week).getByRole('button', { name: 'Marco: Entrega do site' })).toBeInTheDocument()
    expect(
      within(within(week).getByRole('list', { name: 'Horas por espaço' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Pessoal 1h', 'Trabalho 1h30'])

    // Numa coluna estreita cabem dois prazos; abrir o dia mostra todos.
    expect(within(week).queryByRole('button', { name: 'Prazo: Prazo D' })).not.toBeInTheDocument()
    await user.click(within(week).getByRole('button', { name: 'Mais 2 em amanhã' }))
    expect(within(week).getByRole('button', { name: 'Prazo: Prazo D' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?dia=2026-12-22')
    expect(within(week).getByRole('button', { name: /^Amanhã/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a grade se estica para um evento antes das 7h', async () => {
    addEvent(h.db, { title: 'Corrida', starts_at: at(22, '05:30'), ends_at: at(22, '06:15') })
    signedInAt('/agenda')
    const week = await screen.findByRole('region', { name: 'Semana' })
    await within(week).findByRole('button', { name: /Corrida/ })
    expect(week.querySelector('[data-column]')).toHaveAttribute('data-from', '5')
  })

  it('as seis semanas mostram as horas marcadas e levam até lá', async () => {
    addEvent(h.db, {
      title: 'Oficina',
      starts_at: '2027-01-05T17:00:00.000Z',
      ends_at: '2027-01-05T20:00:00.000Z',
    })
    const user = userEvent.setup()
    const { router } = signedInAt('/agenda')
    const weeks = await screen.findByRole('group', { name: 'Semanas' })
    await within(weeks).findByRole('button', { name: '4 a 10 jan 3h' })
    expect(
      within(weeks)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      '14 a 20 dez nada marcado',
      'esta semana nada marcado',
      'próxima nada marcado',
      '4 a 10 jan 3h',
      '11 a 17 jan nada marcado',
      '18 a 24 jan nada marcado',
    ])
    await user.click(within(weeks).getByRole('button', { name: '4 a 10 jan 3h' }))
    expect(router.state.location.search).toBe('?dia=2027-01-04')
    expect(screen.getByRole('heading', { level: 1, name: '4 a 10 janeiro 2027' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(router.state.location.search).toBe('?dia=2026-12-28')
    // Voltando à semana de hoje, abre hoje.
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(router.state.location.search).toBe('')
  })

  it('"Para encaixar" fica embaixo da semana, com quem está esperando', async () => {
    addTask(h.db, { title: 'Escolher a cor' })
    signedInAt('/agenda')
    const tray = await screen.findByRole('region', { name: 'Para encaixar' })
    expect(await within(tray).findByRole('button', { name: 'Escolher a cor' })).toBeInTheDocument()
  })

  it('o horário das horas livres é o das Preferências', async () => {
    const profile = h.db.tables.profiles?.[0] as { preferences: Record<string, unknown> }
    profile.preferences.day_window = { start: 600, end: 1080 }
    signedInAt('/agenda')
    const free = await screen.findByRole('region', { name: 'Horas livres' })
    await waitFor(() => expect(free).toHaveTextContent('8h livres hoje, até as 18h'))
  })

  it('o mês mostra os itens de cada dia e abre a semana do dia', async () => {
    for (const letter of ['A', 'B', 'C', 'D'])
      addTask(h.db, { title: `Prazo ${letter}`, due_at: '2026-12-10T00:00:00.000Z' })
    addMilestone(h.db, { name: 'Entrega do site', due_on: '2027-01-02' })
    const user = userEvent.setup()
    const { router } = signedInAt('/agenda?visao=mes')
    const month = await screen.findByRole('region', { name: 'Mês' })
    expect(screen.getByRole('heading', { level: 1, name: 'Dezembro 2026' })).toBeInTheDocument()
    // Dia de janeiro que aparece na última linha de dezembro.
    expect(await within(month).findByText('Entrega do site')).toBeInTheDocument()
    await user.click(within(month).getByRole('button', { name: '10 dez: 10 4 itens' }))
    expect(router.state.location.search).toBe('?dia=2026-12-10')
    expect(await screen.findByRole('region', { name: 'Semana' })).toBeInTheDocument()
  })

  it('no mês, as setas andam de mês em mês', async () => {
    const user = userEvent.setup()
    signedInAt('/agenda?visao=mes&dia=2026-12-31')
    await user.click(await screen.findByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Janeiro 2027' })).toBeInTheDocument()
  })
})
