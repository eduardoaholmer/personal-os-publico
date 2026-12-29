import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, addTask, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

type Row = Record<string, unknown>
const KINDS = ['tasks', 'events', 'notes', 'project_files', 'finance_bills']
const gone = (day: number) => `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`
const saved = (kind: string, id: string) => h.db.tables[kind]?.find((row) => row.id === id)

/** Como a função do banco responde: o que tem `deleted_at`, com o dia em que some. */
function listTrash({ p_finance }: Row) {
  return KINDS.filter((kind) => kind.startsWith('finance_') === p_finance).flatMap((kind) =>
    (h.db.tables[kind] ?? [])
      .filter((row) => row.deleted_at)
      .map((row) => ({
        kind,
        id: row.id,
        workspace_id: row.workspace_id ?? null,
        deleted_at: row.deleted_at,
        expires_at: new Date(Date.parse(String(row.deleted_at)) + 30 * 86_400_000).toISOString(),
        item: row,
        extra: {},
      })),
  )
}

async function open(path = '/lixeira') {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1 }, { timeout: 4000 })
  return app
}
const press = (name: string | RegExp, scope = screen as Pick<typeof screen, 'findByRole'>) =>
  scope.findByRole('button', { name }).then((button) => userEvent.click(button))
let restore: (() => void) | undefined

beforeEach(() => {
  // Terça, 22 dez 2026, 9h em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  h.db.rpc.trash_items = listTrash
  h.db.rpc.trash_delete = ({ p_items }) => {
    for (const { kind, id } of p_items as { kind: string; id: string }[])
      h.db.tables[kind] = (h.db.tables[kind] ?? []).filter((row) => row.id !== id)
  }
  // A rampa mede a própria largura.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
})
afterEach(() => {
  restore?.()
  restore = undefined
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const addBill = () =>
  (h.db.tables.finance_bills = [
    {
      id: 'conta',
      name: 'Aluguel',
      amount_cents: 9900,
      every_months: 1,
      starts_on: '2026-12-05',
      deleted_at: gone(20),
    },
  ])

describe('lixeira', () => {
  it('vazia explica o prazo, sem botão de esvaziar', async () => {
    await open()
    expect(await screen.findByRole('heading', { name: 'Nada na lixeira' })).toBeInTheDocument()
    expect(screen.getByText(/espera aqui por 30 dias/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Esvaziar' })).not.toBeInTheDocument()
  })

  it('mostra todos os espaços, do que some antes ao mais novo', async () => {
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    addTask(h.db, { id: 'velha', title: 'Recibo', deleted_at: '2026-11-24T12:00:00Z' })
    addTask(h.db, { id: 'nova', title: 'Moldura', workspace_id: 'w2', deleted_at: gone(20) })
    await open()
    expect(await screen.findByText('Recibo', { selector: 'strong' })).toBeInTheDocument()
    const balls = within(screen.getByRole('list', { name: 'Itens na rampa' })).getAllByRole('button')
    expect(balls.map((ball) => ball.getAttribute('aria-label'))).toEqual([
      'Recibo, tarefa, some em 2 dias',
      'Moldura, tarefa, some em 28 dias',
    ])
    const list = screen.getByRole('region', { name: 'Itens na lixeira' })
    expect(within(list).getByText('Tarefa · Pessoal')).toBeInTheDocument()
    expect(within(list).getByText('Tarefa · Trabalho')).toBeInTheDocument()
  })

  it('restaurar devolve o item e desfazer põe de volta com o mesmo prazo', async () => {
    restore = wideScreen()
    addTask(h.db, { id: 'a', title: 'Recibo', deleted_at: gone(10) })
    await open()
    const sheet = await screen.findByRole('article', { name: 'Item aberto' })
    await press('Restaurar', within(sheet))
    expect(await screen.findByText('Recibo: de volta em Tarefas')).toBeInTheDocument()
    await waitFor(() => expect(saved('tasks', 'a')?.deleted_at).toBeNull())
    expect(await screen.findByRole('heading', { name: 'Nada na lixeira' })).toBeInTheDocument()
    await press('Desfazer')
    await waitFor(() => expect(saved('tasks', 'a')?.deleted_at).toBe(gone(10)))
    expect(await screen.findByRole('button', { name: 'Restaurar Recibo' })).toBeInTheDocument()
  })

  it('excluir de vez pede um segundo toque', async () => {
    restore = wideScreen()
    addEvent(h.db, { id: 'a', title: 'Reunião', starts_at: gone(5), ends_at: gone(5), deleted_at: gone(10) })
    await open()
    await press('Excluir de vez')
    expect(saved('events', 'a')).toBeDefined()
    await press('Não tem volta. Excluir?')
    await waitFor(() => expect(saved('events', 'a')).toBeUndefined())
    expect(await screen.findByText('Reunião: excluído de vez')).toBeInTheDocument()
  })

  it('Finanças ficam no filtro delas, e esvaziar não encosta nelas', async () => {
    addTask(h.db, { id: 'a', title: 'Recibo', deleted_at: gone(10) })
    addTask(h.db, { id: 'viva', title: 'Viva' })
    addBill()
    await open()
    expect(await screen.findByRole('button', { name: /^Tudo ?1$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Aluguel')).not.toBeInTheDocument()
    await press(/^Finanças ?1$/)
    expect(await screen.findByRole('button', { name: 'Restaurar Aluguel' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restaurar Recibo' })).not.toBeInTheDocument()
    await press(/^Tudo ?1$/)
    await press('Esvaziar')
    const dialog = await screen.findByRole('dialog', { name: 'Esvaziar a lixeira' })
    expect(within(dialog).getByText(/As Finanças ficam/)).toBeInTheDocument()
    within(dialog).getByRole('button', { name: 'Deslize para esvaziar' }).focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(saved('tasks', 'a')).toBeUndefined())
    expect(saved('tasks', 'viva')).toBeDefined()
    expect(saved('finance_bills', 'conta')).toBeDefined()
    expect(await screen.findByRole('heading', { name: 'Só há itens de Finanças' })).toBeInTheDocument()
  })

  it('excluir um arquivo de vez tira o conteúdo do servidor', async () => {
    restore = wideScreen()
    h.db.tables.project_files = [
      { id: 'pdf', name: 'Contrato.pdf', size_bytes: 1_200_000, project_id: 'p1', deleted_at: gone(10) },
    ]
    h.db.stored.set('project-files/u1/pdf', { body: new Blob(['x']), created_at: gone(1) })
    await open()
    expect(await screen.findByText('1,2 MB. Ocupa espaço até sumir de vez.')).toBeInTheDocument()
    await press('Excluir de vez')
    await press('Não tem volta. Excluir?')
    await waitFor(() => expect(h.db.stored.size).toBe(0))
  })

  it('se a lista não vier, dá para tentar de novo', async () => {
    addTask(h.db, { id: 'a', title: 'Recibo', deleted_at: gone(10) })
    h.db.rpc.trash_items = () => {
      throw new Error('fora do ar')
    }
    await open()
    expect(await screen.findByText('Não deu para abrir a lixeira', {}, { timeout: 8000 })).toBeInTheDocument()
    h.db.rpc.trash_items = listTrash
    await press('Tentar de novo')
    expect(await screen.findByRole('button', { name: 'Restaurar Recibo' })).toBeInTheDocument()
  }, 15_000)

  it('o menu da conta leva à lixeira e diz quantos itens há', async () => {
    addTask(h.db, { id: 'a', title: 'Recibo', deleted_at: gone(10) })
    await open('/tarefas')
    await press(/conta/i)
    const link = await screen.findByRole('link', { name: /Lixeira/ })
    await waitFor(() => expect(link).toHaveTextContent('1'))
    await userEvent.click(link)
    expect(await screen.findByRole('heading', { level: 1, name: 'Lixeira' })).toBeInTheDocument()
  })
})
