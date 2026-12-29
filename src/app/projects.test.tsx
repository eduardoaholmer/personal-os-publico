import { type Session } from '@supabase/supabase-js'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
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
const day = (key: string) => `${key}T00:00:00.000Z`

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

function addProject(patch: Row): Row {
  const row = {
    id: 'p1',
    user_id: 'u1',
    workspace_id: 'w2',
    name: 'Personal OS',
    description: 'Organizar a vida num lugar só.',
    status: 'active',
    stack: ['React', 'Supabase'],
    links: [],
    wip_limit: 2,
    position: 1,
    archived_at: null,
    deleted_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...patch,
  }
  ;(h.db.tables.projects ??= []).push(row)
  return row
}

function addMilestone(patch: Row): Row {
  const row = {
    id: `m${(h.db.tables.milestones ?? []).length + 1}`,
    user_id: 'u1',
    project_id: 'p1',
    name: 'Marco',
    due_on: null,
    completed_at: null,
    position: (h.db.tables.milestones ?? []).length + 1,
    deleted_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...patch,
  }
  ;(h.db.tables.milestones ??= []).push(row)
  return row
}

/** Tela larga: linha do tempo e as quatro colunas. Sem isto, os testes rodam no layout do celular. */
function onDesk() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

const saved = (table: string, id: string) => h.db.tables[table]?.find((row) => row.id === id)
const board = (name: RegExp) => screen.getByRole('region', { name })

async function openProject(path = '/projetos/p1') {
  const view = signedInAt(path)
  await screen.findByRole('heading', { level: 1, name: 'Personal OS' })
  return view
}

describe('projetos', () => {
  beforeEach(() => {
    h.db.tables.projects = []
    h.db.tables.milestones = []
  })

  it('a lista conta os dias até o marco mais perto e mostra o próximo passo', async () => {
    onDesk()
    addProject({})
    addMilestone({ name: 'Fundação', completed_at: '2026-12-05T00:00:00Z' })
    addMilestone({ name: 'Primeira versão', due_on: '2026-12-22' })
    addTask({ project_id: 'p1', workspace_id: 'w2', milestone_id: 'm2', title: 'Tokens' })
    signedInAt('/projetos')
    const list = await screen.findByRole('list', { name: 'Projetos abertos' })
    expect(within(list).getByRole('link', { name: 'Personal OS' })).toHaveAttribute('href', '/projetos/p1')
    expect(within(list).getByText('1 de 2 marcos')).toBeInTheDocument()
    expect(
      within(list).getByRole('button', { name: /Primeira versão 22 dez, em 3 dias/ }),
    ).toBeInTheDocument()
    expect(within(list).getByRole('checkbox', { name: 'Concluir: Tokens' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Linha do tempo dos projetos' })).toHaveTextContent(
      /3 dias até Primeira versão.*Personal OS\. Falta 1 tarefa\./,
    )
  })

  it('avisa quem está em andamento há 14 dias sem novidade, e só ele', async () => {
    onDesk()
    addProject({ id: 'p1', name: 'Parado' })
    addProject({ id: 'p2', name: 'Descansando', status: 'paused' })
    addTask({ project_id: 'p1', created_at: '2026-12-03T12:00:00Z' })
    addTask({ project_id: 'p2', created_at: '2026-12-03T12:00:00Z' })
    signedInAt('/projetos')
    const list = await screen.findByRole('list', { name: 'Projetos abertos' })
    expect(within(list).getAllByText(/Sem novidade/)).toHaveLength(1)
    expect(within(list).getByText('! Sem novidade há 16 dias')).toBeInTheDocument()
    expect(within(list).getByText('Pausado')).toBeInTheDocument()
  })

  it('o cartão do marco muda a data e conclui, com "Desfazer"', async () => {
    const user = userEvent.setup()
    addProject({})
    addMilestone({ name: 'Primeira versão', due_on: '2026-12-22' })
    addTask({ project_id: 'p1', milestone_id: 'm1', title: 'Tokens', due_at: day('2026-12-18') })
    signedInAt('/projetos')
    await user.click(await screen.findByRole('button', { name: /Primeira versão/ }))
    const card = screen.getByRole('dialog')
    expect(card).toHaveTextContent('Em 3 dias. Falta 1 tarefa, ! 1 atrasada.')
    // Um ano pela metade não é data: nada é guardado.
    fireEvent.change(within(card).getByLabelText('Data'), { target: { value: '0202-12-28' } })
    expect(saved('milestones', 'm1')?.due_on).toBe('2026-12-22')
    fireEvent.change(within(card).getByLabelText('Data'), { target: { value: '2026-12-28' } })
    await waitFor(() => expect(saved('milestones', 'm1')?.due_on).toBe('2026-12-28'))

    await user.click(within(card).getByRole('button', { name: 'Concluir marco' }))
    await waitFor(() => expect(saved('milestones', 'm1')?.completed_at).toBeTruthy())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(saved('milestones', 'm1')?.completed_at).toBeNull())
  })

  it('no celular, uma coluna por vez: mover e concluir valem em todas as telas', async () => {
    const user = userEvent.setup()
    addProject({})
    addTask({
      id: 'tk',
      project_id: 'p1',
      workspace_id: 'w2',
      title: 'Escrever testes',
      due_at: day('2026-12-19'),
    })
    const { router } = await openProject()
    const tabs = screen.getByRole('group', { name: 'Coluna' })
    expect(within(tabs).getByRole('button', { name: /Andamento/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(tabs).getByRole('button', { name: /A fazer/ }))

    await user.click(screen.getByRole('button', { name: 'Mover “Escrever testes” para Andamento' }))
    await waitFor(() => expect(saved('tasks', 'tk')?.status).toBe('doing'))
    expect(await screen.findByText('Foi para Em andamento')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Escrever testes' })).not.toBeInTheDocument()
    // O limite do projeto aparece na aba.
    expect(within(tabs).getByText('1 de 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(saved('tasks', 'tk')?.status).toBe('todo'))

    // Concluir no quadro conclui de verdade: aparece feita no "Hoje" de Tarefas.
    await user.click(await screen.findByRole('checkbox', { name: 'Concluir: Escrever testes' }))
    await waitFor(() => expect(saved('tasks', 'tk')?.completed_at).toBeTruthy())
    expect(saved('tasks', 'tk')?.status).toBe('done')
    await act(() => router.navigate('/tarefas'))
    const tasksList = await screen.findByRole('region', { name: 'Lista de tarefas' })
    const todayGroup = within(tasksList).getByRole('region', { name: 'Hoje' })
    expect(within(todayGroup).getByRole('checkbox', { name: 'Reabrir: Escrever testes' })).toBeChecked()
  })

  it('se o servidor recusar, a tarefa volta para a coluna de antes e o aviso diz isso', async () => {
    const user = userEvent.setup()
    addProject({})
    addTask({ id: 'tk', project_id: 'p1', title: 'Escrever testes', status: 'doing' })
    await openProject()
    h.db.failNext.tasks = 'recusado'
    await user.click(screen.getByRole('button', { name: 'Mover “Escrever testes” para Revisão' }))
    expect(await screen.findByText('Não deu para mover a tarefa. Tente de novo.')).toBeInTheDocument()
    expect(screen.queryByText('Foi para Em revisão')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escrever testes' })).toBeInTheDocument()
    expect(saved('tasks', 'tk')?.status).toBe('doing')
  })

  it('a tarefa nova entra em A fazer, no espaço do projeto e no marco escolhido', async () => {
    onDesk()
    const user = userEvent.setup()
    addProject({})
    addMilestone({ name: 'Primeira versão', due_on: '2026-12-22' })
    addTask({ project_id: 'p1', title: 'Já estava', position: 4 })
    await openProject()
    await user.type(screen.getByRole('textbox', { name: 'Nova tarefa' }), 'Configurar dnd{Enter}')
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(2))
    expect(h.db.tables.tasks?.[1]).toMatchObject({
      title: 'Configurar dnd',
      project_id: 'p1',
      workspace_id: 'w2',
      status: 'todo',
    })
    // No topo da coluna, com o campo pronto para a seguinte.
    expect(within(board(/^A fazer/)).getAllByRole('listitem')[0]).toHaveTextContent('Configurar dnd')
    expect(screen.getByRole('textbox', { name: 'Nova tarefa' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: /^Primeira versão/ }))
    expect(screen.queryByText('Já estava')).not.toBeInTheDocument()
    await user.type(
      screen.getByRole('textbox', { name: 'Nova tarefa em Primeira versão' }),
      'Escrever a home{Enter}',
    )
    await waitFor(() => expect(h.db.tables.tasks?.[2]).toMatchObject({ milestone_id: 'm1' }))
  })

  it('passar do limite só avisa; as subtarefas se marcam no cartão', async () => {
    onDesk()
    const user = userEvent.setup()
    addProject({ wip_limit: 1 })
    addTask({ id: 'a', project_id: 'p1', title: 'Montar a home', status: 'doing' })
    addTask({ id: 'b', project_id: 'p1', title: 'Ajustar o menu', status: 'doing' })
    addTask({ id: 'a1', parent_id: 'a', title: 'Fazer o topo' })
    await openProject()
    const doing = board(/^Em andamento, 2 tarefas/)
    expect(within(doing).getByText(/Passou do limite de 1/)).toBeInTheDocument()
    await user.click(within(doing).getByRole('checkbox', { name: 'Fazer o topo' }))
    await waitFor(() => expect(saved('tasks', 'a1')?.status).toBe('done'))
    expect(saved('tasks', 'a')?.status).toBe('doing')
  })

  it('concluir a última de um marco diz isso, e o marco se conclui no quadro', async () => {
    onDesk()
    const user = userEvent.setup()
    addProject({})
    addMilestone({ name: 'Fundação', due_on: '2026-12-22' })
    addTask({ id: 'tk', project_id: 'p1', milestone_id: 'm1', title: 'Tokens' })
    await openProject('/projetos/p1?marco=m1')
    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Tokens' }))
    expect(await screen.findByText('Era a última de Fundação')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Concluir marco' }))
    await waitFor(() => expect(saved('milestones', 'm1')?.completed_at).toBeTruthy())
    expect(screen.getByRole('button', { name: /^Fundação ✓ 19 dez/ })).toBeInTheDocument()
  })

  it('marco novo: um nome basta, e a data já vem sugerida', async () => {
    const user = userEvent.setup()
    addProject({})
    await openProject()
    await user.click(screen.getByRole('button', { name: 'Novo Marco' }))
    const card = screen.getByRole('dialog')
    await user.click(within(card).getByRole('button', { name: 'Criar marco' }))
    expect(within(card).getByText('! Dê um nome ao marco')).toBeInTheDocument()
    await user.type(within(card).getByRole('textbox', { name: 'Nome do marco' }), 'No ar{Enter}')
    await waitFor(() =>
      expect(h.db.tables.milestones?.[0]).toMatchObject({
        name: 'No ar',
        due_on: '2027-01-02',
        project_id: 'p1',
      }),
    )
  })

  it('arquivar tira o projeto da lista sem apagar nada, e "Reabrir" traz de volta', async () => {
    onDesk()
    const user = userEvent.setup()
    addProject({})
    addTask({ project_id: 'p1', workspace_id: 'w2', title: 'Ainda aqui' })
    const { router } = await openProject()
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Arquivar projeto' }))
    await waitFor(() => expect(saved('projects', 'p1')?.archived_at).toBeTruthy())
    expect(saved('projects', 'p1')?.deleted_at).toBeNull()
    expect(h.db.tables.tasks?.[0]?.deleted_at).toBeNull()
    expect(screen.getByText(/Projeto arquivado\. Ele não aparece/)).toBeInTheDocument()

    await act(() => router.navigate('/projetos'))
    expect(await screen.findByRole('heading', { name: 'O que você quer terminar?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Encerrados/ }))
    await user.click(screen.getByRole('button', { name: 'Reabrir Personal OS' }))
    expect(await screen.findByRole('list', { name: 'Projetos abertos' })).toBeInTheDocument()
    await waitFor(() => expect(saved('projects', 'p1')?.archived_at).toBeNull())
  })

  it('o primeiro projeto nasce da pergunta, com limite de 3 em andamento', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/projetos?novo=1')
    const name = await screen.findByRole('textbox', { name: 'Nome do projeto' })
    expect(name).toHaveFocus()
    await user.type(name, 'Site do Trabalho')
    const spaces = screen.getByRole('group', { name: 'Espaço' })
    await user.click(within(spaces).getByRole('button', { name: 'Trabalho' }))
    await user.click(screen.getByRole('button', { name: 'Criar projeto' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Site do Trabalho' })).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/^\/projetos\//)
    await waitFor(() => expect(h.db.tables.projects).toHaveLength(1))
    expect(h.db.tables.projects?.[0]).toMatchObject({
      name: 'Site do Trabalho',
      workspace_id: 'w2',
      status: 'active',
      wip_limit: 3,
    })
  })

  it('com projetos na lista, "Novo projeto" abre o cartão no espaço do filtro', async () => {
    const user = userEvent.setup()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    addProject({})
    signedInAt('/projetos?novo=1')
    const card = await screen.findByRole('dialog', { name: 'Novo projeto' })
    expect(within(card).getByRole('button', { name: 'Trabalho' })).toHaveAttribute('aria-pressed', 'true')
    await user.type(within(card).getByRole('textbox', { name: 'Nome do projeto' }), 'Outro{Enter}')
    await waitFor(() => expect(h.db.tables.projects?.[1]).toMatchObject({ workspace_id: 'w2' }))
    // O que já existia fica com o limite que tinha.
    expect(saved('projects', 'p1')?.wip_limit).toBe(2)
  })

  it('a tarefa pode ser ligada a um projeto pelos detalhes', async () => {
    const user = userEvent.setup()
    addProject({ workspace_id: 'w2' })
    addMilestone({ name: 'Fundação' })
    addTask({ id: 'solta', title: 'Tarefa solta', workspace_id: 'w1' })
    signedInAt('/tarefas?tarefa=solta')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    await user.selectOptions(within(panel).getByRole('combobox', { name: 'Projeto' }), 'p1')
    await waitFor(() =>
      expect(h.db.tables.tasks?.[0]).toMatchObject({
        project_id: 'p1',
        workspace_id: 'w2',
        milestone_id: null,
      }),
    )
    await user.selectOptions(within(panel).getByRole('combobox', { name: 'Marco' }), 'm1')
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.milestone_id).toBe('m1'))
  })

  it('a busca ⌘K encontra projetos', async () => {
    const user = userEvent.setup()
    addProject({})
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    const palette = screen.getByRole('dialog', { name: 'Command palette' })
    await user.type(within(palette).getByRole('combobox'), 'personal')
    const option = await within(palette).findByRole('option', { name: /Personal OS/ })
    expect(option).toHaveTextContent('Projeto')
    await user.click(option)
    expect(await screen.findByRole('heading', { level: 1, name: 'Personal OS' })).toBeInTheDocument()
  })
})
