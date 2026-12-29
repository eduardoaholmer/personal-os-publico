import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'

import { useWorkspaceFilterStore } from '@/features/workspaces'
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
type Row = Record<string, unknown>

// Sábado, 19 dez 2026, 15:00 em São Paulo.
const NOW = new Date('2026-12-19T18:00:00Z')

let seq = 0
function addTask(patch: Row): Row {
  seq += 1
  const row = {
    id: `t${seq}`,
    user_id: 'u1',
    workspace_id: 'w1',
    project_id: null,
    milestone_id: null,
    parent_id: null,
    title: `Tarefa ${seq}`,
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    recurrence: null,
    position: seq,
    completed_at: null,
    deleted_at: null,
    created_at: '2026-12-10T12:00:00.000Z',
    updated_at: '2026-12-10T12:00:00.000Z',
    ...patch,
  }
  ;(h.db.tables.tasks ??= []).push(row)
  return row
}

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })

  seq = 0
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
  const ws = (id: string, name: string, color: string, position: number) => ({
    id,
    user_id: 'u1',
    name,
    color,
    icon: 'star',
    position,
    archived_at: null,
    deleted_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  })
  h.db.tables.workspaces = [ws('w1', 'Pessoal', 'cyan', 1), ws('w2', 'Trabalho', 'blue', 2)]
  h.db.tables.saved_views = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// Sábado, 19 dez 2026, 15:00 em São Paulo.
const TODAY = '2026-12-19'

/** Simula a largura da tela para as media queries (min-width) do app. */
function screenAt(width: number) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    const max = /max-width:\s*(\d+)px/.exec(query)
    const matches = (min ? width >= Number(min[1]) : true) && (max ? width <= Number(max[1]) : true)
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList
  })
}

function registerLayoutRpc() {
  h.db.tables.widget_layouts = []
  h.db.rpc.save_widget_layout = ({ p_breakpoint, p_widgets }) => {
    const rows = (h.db.tables.widget_layouts ??= [])
    const row = rows.find((r) => r.breakpoint === p_breakpoint)
    if (row) row.widgets = p_widgets
    else
      rows.push({
        id: `l-${String(p_breakpoint)}`,
        user_id: 'u1',
        breakpoint: p_breakpoint,
        widgets: p_widgets,
      })
    return rows.find((r) => r.breakpoint === p_breakpoint)
  }
}

/** Quem já dispensou os primeiros passos vê o painel mesmo sem nada. */
function skipGuide() {
  h.db.tables.profiles = [
    { ...h.db.tables.profiles?.[0], preferences: { onboarding_dismissed_at: '2026-12-02T00:00:00Z' } },
  ]
}

const widgetOrder = () =>
  Array.from(document.querySelectorAll('[data-widget]')).map((el) => el.getAttribute('data-widget'))

function seed() {
  addTask({ id: 'late', title: 'Pagar a conta de luz', due_at: `2026-12-18T00:00:00.000Z`, priority: 'high' })
  addTask({ id: 'today', title: 'Revisar proposta', workspace_id: 'w2', due_at: `${TODAY}T00:00:00.000Z` })
  addTask({
    id: 'timed',
    title: 'Ligar para o banco',
    due_at: '2026-12-19T19:30:00.000Z',
    has_time: true,
  })
  addTask({
    id: 'done',
    title: 'Enviar relatório',
    completed_at: '2026-12-19T13:00:00.000Z',
    due_at: `${TODAY}T00:00:00.000Z`,
  })
  addTask({ id: 'later', title: 'Ler capítulo 3', due_at: '2026-12-28T00:00:00.000Z', status: 'doing' })
  h.db.tables.projects = [
    {
      id: 'p1',
      user_id: 'u1',
      workspace_id: 'w2',
      name: 'Site novo',
      description: '',
      status: 'active',
      stack: [],
      links: [],
      wip_limit: null,
      position: 1,
      archived_at: null,
      deleted_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ]
  h.db.tables.milestones = [
    {
      id: 'm1',
      user_id: 'u1',
      project_id: 'p1',
      name: 'Wireframes',
      due_on: '2026-12-15',
      completed_at: '2026-12-15T10:00:00Z',
      position: 1,
      deleted_at: null,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm2',
      user_id: 'u1',
      project_id: 'p1',
      name: 'Lançamento',
      due_on: '2026-12-21',
      completed_at: null,
      position: 2,
      deleted_at: null,
      created_at: '',
      updated_at: '',
    },
  ]
  h.db.tables.notes = [
    {
      id: 'n1',
      user_id: 'u1',
      workspace_id: 'w1',
      folder_id: null,
      title: 'Ideias para o fim de semana',
      content: 'Feira e **cinema**.',
      tags: [],
      favorite: false,
      deleted_at: null,
      created_at: '2026-12-18T12:00:00Z',
      updated_at: '2026-12-18T12:00:00Z',
    },
  ]
}

describe('dashboard', () => {
  beforeEach(() => {
    h.db.tables.projects = []
    h.db.tables.milestones = []
    h.db.tables.notes = []
    h.db.tables.entity_links = []
    registerLayoutRpc()
  })

  it('o agora, o círculo e os blocos saem dos dados', async () => {
    screenAt(1440)
    seed()
    signedInAt('/')
    const now = await screen.findByRole('region', { name: 'Agora' })
    expect(await within(now).findByText('A seguir, em 1h30')).toBeInTheDocument()
    expect(now).toHaveTextContent('Ligar para o banco')
    // Três abertas para hoje (uma atrasada) e uma feita.
    expect(now).toHaveTextContent('1 de 4feitos hoje')

    const tasks = screen.getByRole('region', { name: 'Tarefas' })
    const rows = within(within(tasks).getByRole('tabpanel')).getAllByRole('listitem')
    expect(rows.map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Pagar a conta de luz.*! Venceu ontem$/),
      expect.stringMatching(/^Revisar proposta.*Hoje$/),
      expect.stringMatching(/^Ligar para o banco.*16:30$/),
      expect.stringMatching(/^Enviar relatório.*✓ Feita$/),
    ])
    expect(tasks).toHaveTextContent('1 feita em 7 dias')

    const project = within(screen.getByRole('region', { name: 'Projetos' })).getByRole('link', {
      name: /Site novo/,
    })
    expect(project).toHaveTextContent('1 de 2 marcos')
    expect(project).toHaveTextContent('Lançamento! em 2 dias')

    // O marco a dois dias pede uma decisão.
    const look = screen.getByRole('region', { name: 'Vale olhar' })
    expect(look).toHaveTextContent('Lançamento vence em 2 dias')

    const notes = screen.getByRole('region', { name: 'Notas recentes' })
    expect(within(notes).getByRole('link', { name: /Ideias para o fim de semana/ })).toHaveAttribute(
      'href',
      '/anotacoes/n1',
    )
  })

  it('o que muda nos módulos aparece sem recarregar', async () => {
    const user = userEvent.setup()
    screenAt(1440)
    seed()
    const { router } = signedInAt('/')
    const tasks = await screen.findByRole('region', { name: 'Tarefas' })

    // Concluir: a tarefa vai para o fim, marcada, e o círculo anda.
    await user.click(await within(tasks).findByRole('checkbox', { name: 'Concluir: Revisar proposta' }))
    expect(await within(tasks).findByRole('checkbox', { name: 'Reabrir: Revisar proposta' })).toBeChecked()
    expect(screen.getByRole('region', { name: 'Agora' })).toHaveTextContent('2 de 4feitos hoje')
    await waitFor(() => expect(h.db.tables.tasks?.find((t) => t.id === 'today')?.completed_at).toBeTruthy())

    // Sem data no texto, a tarefa do campo é para hoje; com data, vale a que foi escrita.
    const field = within(tasks).getByRole('textbox', { name: 'Adicionar tarefa para hoje' })
    await user.type(field, 'Comprar café{Enter}')
    expect(await within(tasks).findByRole('checkbox', { name: 'Concluir: Comprar café' })).toBeInTheDocument()
    await user.type(field, 'Lavar o carro amanhã{Enter}')
    await waitFor(() =>
      expect(h.db.tables.tasks?.slice(-2)).toMatchObject([
        { title: 'Comprar café', due_at: `${TODAY}T00:00:00.000Z` },
        { title: 'Lavar o carro', due_at: '2026-12-20T00:00:00.000Z' },
      ]),
    )

    // Criar uma nota em Anotações e voltar: aparece em Notas recentes.
    await act(() => router.navigate('/anotacoes'))
    await user.click(await screen.findByRole('button', { name: 'Nota' }))
    // O editor é carregado sob demanda: com a suíte toda rodando, pode passar de 1 s.
    await user.type(
      await screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 }),
      'Lista do mercado',
    )
    await waitFor(() => expect(h.db.tables.notes?.some((n) => n.title === 'Lista do mercado')).toBe(true), {
      timeout: 3000,
    })
    await act(() => router.navigate('/'))
    const notes = await screen.findByRole('region', { name: 'Notas recentes' })
    expect(within(notes).getAllByRole('link', { name: /Lista do mercado|Ideias/ })[0]).toHaveTextContent(
      'Lista do mercado',
    )
  })

  it('o layout salvo no computador não mexe no celular', async () => {
    const user = userEvent.setup()
    screenAt(1440)
    seed()
    const first = signedInAt('/')
    await screen.findByRole('region', { name: 'Notas recentes' })
    expect(widgetOrder()).toEqual(['tarefas', 'olhar', 'projetos', 'notas'])

    await user.click(screen.getByRole('button', { name: 'Editar blocos' }))
    const panel = screen.getByRole('dialog', { name: 'Editar blocos' })
    expect(within(panel).getByRole('button', { name: 'Pronto' })).toHaveFocus()
    // O "Agora" não está na lista: não se move nem se esconde.
    expect(within(panel).queryByRole('button', { name: /Agora/ })).not.toBeInTheDocument()
    expect(within(panel).getByText('Aparece quando você cria um hábito')).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Esconder Notas recentes' }))
    expect(widgetOrder()).toEqual(['tarefas', 'olhar', 'projetos'])
    const up = within(panel).getByRole('button', { name: 'Subir Vale olhar' })
    await user.click(up)
    expect(widgetOrder()).toEqual(['olhar', 'tarefas', 'projetos'])
    // Na ponta, o botão para de agir sem perder o foco.
    expect(up).toHaveFocus()
    expect(up).toHaveAttribute('aria-disabled', 'true')
    await user.click(up)
    expect(widgetOrder()).toEqual(['olhar', 'tarefas', 'projetos'])

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Editar blocos' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar blocos' })).toHaveFocus()
    await waitFor(() => expect(h.db.tables.widget_layouts).toHaveLength(1))
    expect(h.db.tables.widget_layouts?.[0]).toMatchObject({ breakpoint: 'desktop' })
    first.unmount()

    // No celular, o padrão continua.
    vi.restoreAllMocks()
    screenAt(375)
    signedInAt('/')
    await screen.findByRole('region', { name: 'Notas recentes' })
    expect(widgetOrder()).toEqual(['tarefas', 'olhar', 'projetos', 'notas'])
  })

  it('voltar ao padrão desfaz a ordem da faixa', async () => {
    const user = userEvent.setup()
    screenAt(1440)
    skipGuide()
    h.db.tables.widget_layouts = [
      {
        id: 'l1',
        user_id: 'u1',
        breakpoint: 'desktop',
        // Um layout do painel antigo, com um bloco que não existe mais.
        widgets: [
          { id: 'notas', hidden: false },
          { id: 'indicadores', hidden: false },
          { id: 'tarefas', hidden: true },
        ],
      },
    ]
    signedInAt('/')
    await screen.findByRole('region', { name: 'Notas recentes' })
    expect(widgetOrder()).toEqual(['notas', 'projetos'])
    await user.click(screen.getByRole('button', { name: 'Editar blocos' }))
    await user.click(screen.getByRole('button', { name: 'Voltar ao padrão' }))
    expect(widgetOrder()).toEqual(['tarefas', 'projetos', 'notas'])
  })

  it('sem dados: estados vazios explicam e oferecem ação', async () => {
    screenAt(1440)
    skipGuide()
    signedInAt('/')
    expect(await screen.findByText('Nada marcado para hoje.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Novo evento' })).toHaveAttribute('href', '/agenda?novo=1')
    expect(await screen.findByText('Nenhuma tarefa ainda')).toBeInTheDocument()
    expect(screen.getByText('Nenhum projeto ativo')).toBeInTheDocument()
    expect(screen.getByText('Nenhuma anotação ainda')).toBeInTheDocument()
    expect(widgetOrder()).toEqual(['tarefas', 'projetos', 'notas'])
  })

  it('falha ao carregar: o agora e as tarefas mostram erro, nunca zeros', async () => {
    const user = userEvent.setup()
    screenAt(1440)
    seed()
    h.db.failNext.tasks = 'falhou'
    signedInAt('/')
    const now = await screen.findByRole('region', { name: 'Agora' })
    expect(await within(now).findByText('Não deu para carregar o seu dia')).toBeInTheDocument()
    expect(now).not.toHaveTextContent('feitos hoje')
    expect(await screen.findByText('Não deu para carregar as tarefas')).toBeInTheDocument()
    await user.click(within(now).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(now).findByText('Ligar para o banco', { selector: 'p' })).toBeInTheDocument()
  })

  it('módulo que não carrega fica no lugar, com o erro, e não pede tudo de novo sem parar', async () => {
    screenAt(1440)
    seed()
    const broken = ['workouts', 'habits', 'study_courses']
    const reads = () => h.db.calls.filter((c) => c.op === 'select' && broken.includes(c.table)).length
    for (const table of broken)
      Object.defineProperty(h.db.failNext, table, { get: () => 'caiu', set: () => {}, configurable: true })
    signedInAt('/')
    expect(await screen.findByText('Não deu para carregar os treinos')).toBeInTheDocument()
    expect(await screen.findByText('Não deu para carregar os hábitos')).toBeInTheDocument()
    expect(await screen.findByText('Não deu para carregar os estudos')).toBeInTheDocument()
    const before = reads()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(reads() - before).toBeLessThanOrEqual(broken.length)
    expect(screen.getByText('Ligar para o banco', { selector: 'p' })).toBeInTheDocument()
  })
})

describe('busca (⌘K)', () => {
  it('falha ao carregar avisa que a busca pode estar incompleta e tenta de novo', async () => {
    const user = userEvent.setup()
    screenAt(1440)
    seed()
    registerLayoutRpc()
    h.db.failNext.notes = 'falhou'
    signedInAt('/')
    expect(await screen.findByText('Não deu para carregar as notas')).toBeInTheDocument()
    // Abrir a busca já tenta de novo sozinho; aqui essa nova tentativa também falha.
    h.db.failNext.notes = 'falhou de novo'
    await user.click(screen.getByRole('button', { name: /Buscar ou executar/ }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/Parte dos seus dados não carregou/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() =>
      expect(within(dialog).queryByText(/Parte dos seus dados não carregou/)).not.toBeInTheDocument(),
    )
  })
})
