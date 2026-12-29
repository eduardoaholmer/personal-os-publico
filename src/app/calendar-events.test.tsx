import { type Session } from '@supabase/supabase-js'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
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
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
})

afterEach(() => {
  vi.useRealTimers()
})

const at = (day: number, hour: string) => new Date(`2026-12-${day}T${hour}:00-03:00`).toISOString()
const dentist = { id: 'e1', title: 'Dentista', starts_at: at(21, '10:00'), ends_at: at(21, '11:00') }
const updates = () =>
  h.db.calls.filter((c) => c.table === 'events' && c.op === 'update').map((c) => c.payload)

async function openDentist(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^Evento: Dentista/ }))
  return screen.getByRole('dialog', { name: 'Editar evento, Pessoal' })
}

describe('eventos no calendário', () => {
  it('cria pelo primeiro vão do dia e deixa desfazer', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda')
    await user.click(await screen.findByRole('button', { name: '11h livres às 11:00. Marcar algo' }))
    const card = screen.getByRole('dialog', { name: 'Novo evento, 11h livres' })
    expect(within(card).getByLabelText('Começa')).toHaveValue('11:00')
    expect(within(card).getByLabelText('Termina')).toHaveValue('12:00')
    await user.click(within(card).getByRole('button', { name: '1h30' }))
    await user.type(within(card).getByLabelText('Nome do evento'), 'Academia{Enter}')

    expect(
      await screen.findByRole('button', { name: 'Evento: Academia 11:00 Até 12:30' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Marcado para hoje, 11:00')).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.events?.[1]).toMatchObject({
        title: 'Academia',
        starts_at: at(21, '11:00'),
        ends_at: at(21, '12:30'),
        workspace_id: 'w1',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Evento: Academia/ })).not.toBeInTheDocument(),
    )
  })

  it('avisa quando bate com outro e explica o que falta', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda?novo=1&hora=630')
    const card = await screen.findByRole('dialog', { name: 'Novo evento' })
    expect(await within(card).findByText('! Bate com Dentista, 10:00 a 11:00')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Criar evento' }))
    expect(within(card).getByText(/Dê um nome ao evento/)).toBeInTheDocument()
    expect(h.db.tables.events).toHaveLength(1)
  })

  it('num vão, dá para encaixar uma tarefa em vez de criar um evento', async () => {
    addTask(h.db, { id: 'late', title: 'Devolver os livros', due_at: '2026-12-18T00:00:00.000Z' })
    const user = userEvent.setup()
    signedInAt('/agenda?novo=1&hora=960')
    const card = await screen.findByRole('dialog', { name: /Novo evento/ })
    const fit = await within(card).findByRole('region', { name: 'Ou encaixe uma tarefa às 16:00' })
    await user.click(within(fit).getByRole('button', { name: /Devolver os livros/ }))
    expect(
      await screen.findByRole('button', { name: 'Tarefa: Devolver os livros 16:00' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.tasks?.[0]).toMatchObject({ due_at: at(21, '16:00'), has_time: true }),
    )
  })

  it('guarda sozinho só o campo mudado', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda')
    const card = await openDentist(user)
    expect(within(card).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    await user.type(within(card).getByLabelText('Local'), 'Sala 3')
    await user.tab()
    await waitFor(() => expect(h.db.tables.events?.[0]).toMatchObject({ location: 'Sala 3' }))
    expect(updates()).toEqual([{ location: 'Sala 3' }])

    await user.click(within(card).getByRole('button', { name: '2h' }))
    await waitFor(() => expect(h.db.tables.events?.[0]).toMatchObject({ ends_at: at(21, '12:00') }))
    expect(updates()).toHaveLength(2)
  })

  it('o que foi escrito se guarda mesmo fechando na hora', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda')
    const card = await openDentist(user)
    await user.type(within(card).getByLabelText('Nome do evento'), ' da Ana')
    await user.click(within(card).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(h.db.tables.events?.[0]).toMatchObject({ title: 'Dentista da Ana' }))
  })

  it('um campo pela metade não estraga o que está guardado', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda')
    const card = await openDentist(user)
    fireEvent.change(within(card).getByLabelText('Termina'), { target: { value: '09:00' } })
    fireEvent.blur(within(card).getByLabelText('Termina'))
    expect(within(card).getByText(/O fim precisa ser depois do começo/)).toBeInTheDocument()
    await user.selectOptions(within(card).getByLabelText('Espaço'), 'w2')
    await waitFor(() => expect(h.db.tables.events?.[0]).toMatchObject({ workspace_id: 'w2' }))
    expect(updates()).toEqual([{ workspace_id: 'w2' }])
  })

  it('exclui com "Desfazer"', async () => {
    addEvent(h.db, dentist)
    const user = userEvent.setup()
    signedInAt('/agenda')
    await user.click(within(await openDentist(user)).getByRole('button', { name: 'Excluir' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Evento: Dentista/ })).not.toBeInTheDocument(),
    )
    expect(screen.getByText('Evento excluído')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.events?.[0]?.deleted_at).toBeTruthy())
  })

  it('numa série, primeiro se escolhe a que vale a mudança', async () => {
    addEvent(h.db, { ...dentist, recurrence: 'FREQ=WEEKLY;BYDAY=MO', recurrence_skip: [] })
    const user = userEvent.setup()
    signedInAt('/agenda')
    const card = await openDentist(user)
    expect(within(card).getByRole('radio', { name: 'Só este' })).toBeChecked()
    fireEvent.change(within(card).getByLabelText('Começa'), { target: { value: '15:00' } })
    await user.click(within(card).getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Só este evento mudou')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.events).toHaveLength(2))
    expect(h.db.tables.events?.[0]).toMatchObject({ recurrence_skip: ['2026-12-21'] })
    expect(h.db.tables.events?.[1]).toMatchObject({ starts_at: at(21, '15:00'), recurrence: null })
  })
})
