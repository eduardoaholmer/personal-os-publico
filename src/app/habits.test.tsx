import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addTask, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

const STAMP = '2026-12-01T00:00:00Z'
const base = { user_id: 'u1', deleted_at: null, created_at: STAMP, updated_at: STAMP }

function addHabit(id: string, name: string, patch: Record<string, unknown> = {}, days: number[] = []) {
  ;(h.db.tables.habits ??= []).push({
    ...base,
    id,
    workspace_id: 'w1',
    name,
    frequency: 'daily',
    source: 'manual',
    remind_at: null,
    pauses: [],
    starts_on: '2026-12-01',
    ...patch,
  })
  for (const day of days)
    (h.db.tables.habit_logs ??= []).push({
      ...base,
      id: `${id}-${day}`,
      habit_id: id,
      day: `2026-12-${String(day).padStart(2, '0')}`,
    })
}

function addSession(id: string, startedAt: string, finishedAt: string | null) {
  ;(h.db.tables.workout_sessions ??= []).push({
    ...base,
    id,
    workspace_id: 'w1',
    workout_id: 'f1',
    name: 'Treino A',
    plan: [],
    entries: [],
    notes: '',
    started_at: startedAt,
    finished_at: finishedAt,
  })
}

const logs = () => (h.db.tables.habit_logs ?? []).filter((l) => !l.deleted_at)

function open(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}

beforeEach(() => {
  // Terça, 22 dez 2026, 9h em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
})
afterEach(() => vi.useRealTimers())

describe('celular', () => {
  it('sem hábitos, a frase cria o primeiro com os dias, a hora e um "Desfazer"', async () => {
    const user = userEvent.setup()
    open('/habitos')
    expect(await screen.findByRole('heading', { name: 'Comece com um só' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Criar' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Meditar seg, qua e sex às 7h' }))
    const field = screen.getByLabelText('Novo hábito')
    expect(field).toHaveFocus()
    expect(screen.getByText('Seg, qua e sex')).toBeInTheDocument()
    expect(screen.getByText('07:00')).toBeInTheDocument()
    await user.keyboard('{Enter}')

    const free = await screen.findByRole('list', { name: 'Fora do dia' })
    expect(within(free).getByText('Começa na quarta')).toBeInTheDocument()
    expect(screen.getByText('Hoje nenhum hábito pede nada')).toBeInTheDocument()
    expect(screen.getByLabelText('Novo hábito')).toHaveValue('')
    await waitFor(() =>
      expect(h.db.tables.habits?.[0]).toMatchObject({
        name: 'Meditar',
        frequency: 'days:135',
        remind_at: '07:00',
        starts_on: '2026-12-22',
        workspace_id: 'w1',
        source: 'manual',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByRole('heading', { name: 'Comece com um só' })).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.habits?.[0]?.deleted_at).not.toBeNull())
  })

  it('um toque marca o dia, outro desfaz, e a sequência acompanha', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler', {}, [19, 20, 21])
    open('/habitos')
    expect(await screen.findByText('Falta Ler')).toBeInTheDocument()
    expect(screen.getByText('Falta Ler').parentElement).toHaveTextContent('0 de 1 feitos hoje')
    expect(screen.getByText('3 dias seguidos')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ler, hoje: por fazer' }))
    expect(await screen.findByText('Dia completo')).toBeInTheDocument()
    expect(screen.getByText('amanhã pede Ler')).toBeInTheDocument()
    expect(screen.getByText('4 dias seguidos')).toBeInTheDocument()
    await waitFor(() => expect(logs()).toHaveLength(4))

    await user.click(screen.getByRole('button', { name: 'Ler, hoje: feito', pressed: true }))
    expect(await screen.findByText('Falta Ler')).toBeInTheDocument()
    await waitFor(() => expect(logs()).toHaveLength(3))
  })

  it('dia marcado em dois aparelhos: desfazer tira os dois registros', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler', {}, [22])
    h.db.tables.habit_logs?.push({ ...base, id: 'outro', habit_id: 'h1', day: '2026-12-22' })
    open('/habitos')
    await user.click(await screen.findByRole('button', { name: 'Ler, hoje: feito' }))
    expect(await screen.findByRole('button', { name: 'Ler, hoje: por fazer' })).toBeInTheDocument()
    await waitFor(() => expect(logs()).toHaveLength(0))
  })

  it('dia esquecido: emenda a corda, e o "Desfazer" devolve o furo', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler', {}, [15, 16, 17, 18, 19, 21])
    open('/habitos')
    await screen.findByText('Falta Ler')
    const days = screen.getByRole('group', { name: 'Dia' })
    // Os sete dias que ainda se marcam e hoje.
    expect(within(days).getAllByRole('button')).toHaveLength(8)
    await user.click(within(days).getByRole('button', { name: /^dom\s*20\s*0 de 1$/ }))
    expect(screen.getByText('Faltou marcar Ler').parentElement).toHaveTextContent('no domingo, 20')
    await user.click(screen.getByRole('button', { name: 'Ler, 20 dez: faltou' }))
    expect(await screen.findByText('Corda emendada')).toBeInTheDocument()
    expect(screen.getByText(/Ler, de 1 para 7 dias/)).toBeInTheDocument()
    expect(screen.getByText('7 dias seguidos')).toBeInTheDocument()
    await waitFor(() => expect(logs()).toHaveLength(7))
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByRole('button', { name: 'Ler, 20 dez: faltou' })).toBeInTheDocument()
    await waitFor(() => expect(logs()).toHaveLength(6))
  })

  it('pausar tira o hábito do dia sem perder a sequência; retomar devolve', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler', {}, [20, 21])
    open('/habitos')
    await user.click(await screen.findByText('Ler'))
    const sheet = screen.getByRole('dialog', { name: 'Ler' })
    expect(within(sheet).getByRole('heading', { name: '2 dias seguidos' })).toBeInTheDocument()
    expect(within(sheet).getByText('É a sua maior sequência até agora.')).toBeInTheDocument()
    expect(within(sheet).getByText(/^Nos últimos 30 dias, faltou: 1 dez, 2 dez/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Pausar' }))
    expect(await within(sheet).findByText('Em pausa com 2 dias')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.habits?.[0]?.pauses).toEqual([{ from: '2026-12-22', to: null }]))
    await user.click(within(sheet).getByRole('button', { name: 'Fechar' }))
    expect(screen.getByText('Hoje nenhum hábito pede nada')).toBeInTheDocument()

    vi.setSystemTime(new Date('2026-12-25T12:00:00Z'))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await user.click(screen.getByRole('button', { name: 'Retomar Ler' }))
    await waitFor(() =>
      expect(h.db.tables.habits?.[0]?.pauses).toEqual([{ from: '2026-12-22', to: '2026-12-24' }]),
    )
    expect(screen.getByText('2 dias seguidos')).toBeInTheDocument()
    // Retomou sem querer: volta para a pausa que estava aberta.
    const [undo] = screen.getAllByRole('button', { name: 'Desfazer' }).slice(-1)
    await user.click(undo as HTMLElement)
    await waitFor(() => expect(h.db.tables.habits?.[0]?.pauses).toEqual([{ from: '2026-12-22', to: null }]))
  })

  it('"Treinar" se marca pelo treino terminado, não pela mão', async () => {
    addHabit('h1', 'Treinar', { frequency: 'week:4', source: 'workouts' })
    addSession('s1', '2026-12-21T12:00:00Z', '2026-12-21T13:00:00Z')
    addSession('s2', '2026-12-22T11:30:00Z', null)
    open('/habitos')
    expect(await screen.findByText('1 de 4 na semana')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir treinar' })).toHaveAttribute('href', '/treinos')
    expect(screen.queryByRole('button', { name: /Treinar, hoje/ })).not.toBeInTheDocument()
  })

  it('erro ao carregar mostra como tentar de novo', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler')
    h.db.failNext.habit_logs = 'falhou'
    open('/habitos')
    await screen.findByText('Não deu para carregar os hábitos')
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('button', { name: 'Ler, hoje: por fazer' })).toBeInTheDocument()
  })

  it('espaço sem hábitos diz isso, e o que nasce ali é dele', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler')
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    open('/habitos?editar=novo')
    expect(await screen.findByRole('heading', { name: 'Nenhum hábito em Trabalho' })).toBeInTheDocument()
    expect(screen.getByLabelText('Novo hábito')).toHaveFocus()
    await user.type(screen.getByLabelText('Novo hábito'), 'revisar a caixa de entrada{Enter}')
    await waitFor(() =>
      expect(h.db.tables.habits?.[1]).toMatchObject({
        name: 'Revisar a caixa de entrada',
        workspace_id: 'w2',
      }),
    )
  })
})

describe('computador', () => {
  let restore: () => void
  beforeEach(() => void (restore = wideScreen()))
  afterEach(() => restore())

  const rows = async () =>
    within(await screen.findByRole('list', { name: 'Hábitos' })).getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
    ]

  it('uma corda por hábito, os detalhes do primeiro, e troca ao escolher outro', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler', {}, [21, 22])
    addHabit('h2', 'Meditar', { frequency: 'days:135' }, [18])
    open('/habitos')
    const [read, meditate] = await rows()
    expect(within(read).getByText('. 2 dias seguidos')).toBeInTheDocument()
    expect(within(read).getByRole('button', { name: 'Feito Ler', pressed: true })).toBeInTheDocument()
    expect(within(read).queryByRole('button', { name: /amanhã/ })).not.toBeInTheDocument()
    expect(within(meditate).getByRole('button', { name: 'Meditar, ontem: faltou' })).toBeInTheDocument()
    expect(within(meditate).getByText('volta na quarta')).toBeInTheDocument()
    // De 15 em diante se marca; antes, a corda só mostra.
    expect(within(read).getByRole('button', { name: 'Ler, 15 dez: faltou' })).toBeInTheDocument()
    expect(within(read).queryByRole('button', { name: /14 dez/ })).not.toBeInTheDocument()

    expect(screen.getByRole('region', { name: 'Detalhes de Ler' })).toBeInTheDocument()
    await user.click(within(meditate).getByText('Meditar'))
    expect(screen.getByRole('region', { name: 'Detalhes de Meditar' })).toBeInTheDocument()
  })

  it('as teclas de número marcam a linha, menos quando se escreve', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler')
    addHabit('h2', 'Alongar')
    open('/habitos')
    await rows()
    await user.keyboard('2')
    expect(await screen.findByRole('button', { name: 'Feito Alongar' })).toBeInTheDocument()
    await waitFor(() => expect(logs()).toMatchObject([{ habit_id: 'h2', day: '2026-12-22' }]))
    await user.type(screen.getByLabelText('Novo hábito'), 'Correr 1 km')
    expect(screen.getByRole('button', { name: 'Marcar Ler' })).toBeInTheDocument()
  })

  it('o hábito novo entra na lista e já recebe o foco para marcar; Editar muda a frequência', async () => {
    const user = userEvent.setup()
    addHabit('h1', 'Ler')
    open('/habitos')
    await rows()
    await user.type(screen.getByLabelText('Novo hábito'), 'correr 3x por semana{Enter}')
    const mark = await screen.findByRole('button', { name: 'Marcar Correr' })
    await waitFor(() => expect(mark).toHaveFocus())
    const details = screen.getByRole('region', { name: 'Detalhes de Correr' })
    await user.click(within(details).getByRole('button', { name: 'Editar Correr' }))

    const form = screen.getByRole('dialog', { name: 'Editar hábito' })
    await user.click(within(form).getByRole('radio', { name: 'Dias' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    expect(within(form).getByText(/pelo menos um dia/)).toBeInTheDocument()
    for (const day of ['terça', 'quinta']) await user.click(within(form).getByRole('button', { name: day }))
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(h.db.tables.habits?.[1]?.frequency).toBe('days:24'))
    expect(within(details).getByText('Ter e qui')).toBeInTheDocument()
  })

  it('metas contam treinos e tarefas do projeto, dizem o ritmo, e a nova nasce para o ano', async () => {
    const user = userEvent.setup()
    h.db.tables.projects = [
      {
        ...base,
        id: 'p1',
        workspace_id: 'w1',
        name: 'Leituras',
        archived_at: null,
        status: 'active',
        stack: [],
        links: [],
        description: '',
      },
    ]
    addTask(h.db, { project_id: 'p1', status: 'done', completed_at: '2026-12-10T12:00:00Z' })
    addTask(h.db, { project_id: 'p1' })
    addSession('s1', '2026-12-21T12:00:00Z', '2026-12-21T13:00:00Z')
    const goal = { ...base, workspace_id: 'w1', source: 'workouts', habit_id: null, project_id: null }
    h.db.tables.goals = [
      { ...goal, id: 'g1', name: 'Estrear', target: 1, starts_on: '2026-01-01', ends_on: '2026-12-31' },
      { ...goal, id: 'g2', name: 'Dez em dez', target: 10, starts_on: '2026-12-18', ends_on: '2026-12-27' },
    ]
    open('/habitos')
    const goals = await screen.findByRole('region', { name: 'Metas' })
    expect(await within(goals).findByText('✓ Cumprida')).toBeInTheDocument()
    expect(within(goals).getByText('conta os treinos terminados')).toBeInTheDocument()
    // Quatro dias inteiros já passaram e só um treino foi feito.
    expect(within(goals).getByText('3 atrás do ritmo')).toBeInTheDocument()
    expect(within(goals).getByText('faltam 9 em 6 dias')).toBeInTheDocument()
    expect(within(goals).getByText(/onde você estaria hoje/)).toBeInTheDocument()

    await user.click(within(goals).getByRole('button', { name: 'Nova meta' }))
    const form = screen.getByRole('dialog', { name: 'Nova meta' })
    await user.type(within(form).getByLabelText('Nome'), 'Ler 12 livros')
    await user.selectOptions(within(form).getByLabelText('O que conta'), 'Leituras')
    await user.type(within(form).getByLabelText('Quantas vezes'), '12')
    await user.click(within(form).getByRole('button', { name: 'Criar meta' }))
    const created = (await within(goals).findByText('Ler 12 livros')).closest('button') as HTMLElement
    expect(created).toHaveTextContent('1 de 12')
    await waitFor(() =>
      expect(h.db.tables.goals?.[2]).toMatchObject({
        source: 'project',
        project_id: 'p1',
        starts_on: '2026-01-01',
        ends_on: '2026-12-31',
      }),
    )
  })
})

it('o dashboard mostra e marca os hábitos de hoje; sem hábitos, o bloco não existe', async () => {
  const user = userEvent.setup()
  addHabit('h1', 'Ler')
  addHabit('h2', 'Meditar', { frequency: 'days:135' })
  open('/')
  const widget = await screen.findByRole('region', { name: 'Hábitos' })
  expect(widget).toHaveTextContent('0 de 1 hoje')
  expect(within(widget).queryByText('Meditar')).not.toBeInTheDocument()
  await user.click(within(widget).getByRole('button', { name: /^Ler, hoje: por fazer/, pressed: false }))
  expect(
    await within(widget).findByRole('button', { name: /^Ler, hoje: feito/, pressed: true }),
  ).toBeInTheDocument()
  expect(widget).toHaveTextContent('1 de 1 hoje')
})
