import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
const profile = () => h.db.tables.profiles?.[0] as Row
const workspaces = () => (h.db.tables.workspaces ?? []) as Row[]

function seedDefaults() {
  const now = new Date().toISOString()
  const defaults = [
    ['Pessoal', 'cyan', 'home'],
    ['Trabalho', 'blue', 'briefcase'],
    ['Projetos pessoais', 'violet', 'code'],
    ['Estudos', 'magenta', 'book'],
  ] as const
  h.db.tables.workspaces = defaults.map(([name, color, icon], index) => ({
    id: `w${index + 1}`,
    user_id: 'u1',
    name,
    color,
    icon,
    position: index + 1,
    archived_at: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
  }))
  ;(profile().preferences as Row).workspaces_seeded_at = now
  return h.db.tables.workspaces
}

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

const sidebar = () => screen.getByRole('complementary', { name: 'Navegação principal' })
const sidebarSpaces = () => within(sidebar()).getByRole('region', { name: 'Espaços' })
const sidebarSpaceNames = () =>
  within(sidebarSpaces())
    .getAllByRole('button')
    .map((b) => b.textContent)

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.transparency
  useWorkspaceFilterStore.setState({ filter: 'all' })
  h.db = createFakeDb()
  h.db.tables.profiles = [
    { id: 'u1', display_name: null, timezone: 'America/Sao_Paulo', week_start: 1, preferences: {} },
  ]
  h.db.rpc.seed_default_workspaces = () => seedDefaults()
  h.db.rpc.merge_profile_preferences = ({ patch }) => {
    Object.assign(profile().preferences as Row, patch)
    return { ...profile() }
  }
})

describe('primeiro acesso', () => {
  it('cria os quatro espaços e mostra os primeiros passos', async () => {
    signedInAt('/')
    expect(await within(sidebarSpaces()).findByRole('button', { name: 'Pessoal' })).toBeInTheDocument()
    expect(sidebarSpaceNames()).toEqual(['Pessoal', 'Trabalho', 'Projetos pessoais', 'Estudos'])
    expect(h.db.calls.filter((c) => c.table === 'rpc:seed_default_workspaces')).toHaveLength(1)

    const card = await screen.findByRole('region', { name: 'O que está na sua cabeça?' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(3)
    expect(within(card).getByText(/Criar seus espaços/)).toHaveTextContent('(feito)')
    expect(within(card).getByText('Pessoal, Trabalho, Projetos pessoais e Estudos')).toBeInTheDocument()
    expect(within(card).getByText(/Adicionar à tela inicial/)).toBeInTheDocument()
  })

  it('não recria espaços quando a conta já tem algum', async () => {
    seedDefaults()
    signedInAt('/')
    await within(sidebarSpaces()).findByRole('button', { name: 'Estudos' })
    expect(h.db.calls.some((c) => c.table === 'rpc:seed_default_workspaces')).toBe(false)
  })

  it('dispensar o guia some com ele e guarda no perfil', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/')
    const card = await screen.findByRole('region', { name: 'O que está na sua cabeça?' })
    await user.click(within(card).getByRole('button', { name: 'Dispensar guia' }))
    expect(await screen.findByRole('region', { name: 'Agora' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'O que está na sua cabeça?' })).not.toBeInTheDocument()
    await waitFor(() => expect((profile().preferences as Row).onboarding_dismissed_at).toBeTruthy())
  })

  it('a primeira tarefa sai dali e o dia começa', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/')
    const card = await screen.findByRole('region', { name: 'O que está na sua cabeça?' })
    await user.type(within(card).getByRole('textbox', { name: 'Primeira tarefa' }), 'Pagar o condomínio')
    await user.click(within(card).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('region', { name: 'Agora' })).toBeInTheDocument()
    await waitFor(() =>
      expect(h.db.tables.tasks).toMatchObject([{ title: 'Pagar o condomínio', due_at: null }]),
    )
  })

  it('a saudação usa o primeiro nome do perfil', async () => {
    seedDefaults()
    profile().display_name = 'Ana Souza'
    signedInAt('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: /^(Bom dia|Boa tarde|Boa noite), Ana$/ }),
    ).toBeInTheDocument()
  })
})

describe('filtro global por espaço', () => {
  it('chips, sidebar e seletor mudam o mesmo filtro, lembrado entre sessões', async () => {
    const user = userEvent.setup()
    seedDefaults()
    const { unmount } = signedInAt('/')
    const filter = await screen.findByRole('group', { name: 'Filtrar por espaço' })
    await user.click(within(filter).getByRole('button', { name: 'Trabalho' }))

    expect(within(filter).getByRole('button', { name: 'Trabalho' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(filter).getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(sidebarSpaces()).getByRole('button', { name: 'Trabalho' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(sidebar()).getByRole('button', { name: /Espaço\s*Trabalho/ })).toBeInTheDocument()
    const stored = JSON.parse(localStorage.getItem('personal-os:workspace-filter') ?? '{}') as {
      state: { filter: string }
    }
    expect(stored.state.filter).toBe('w2')

    // Outra sessão: memória zerada, o filtro volta do armazenamento local.
    unmount()
    const saved = localStorage.getItem('personal-os:workspace-filter') ?? ''
    useWorkspaceFilterStore.setState({ filter: 'all' })
    localStorage.setItem('personal-os:workspace-filter', saved)
    await useWorkspaceFilterStore.persist.rehydrate()
    signedInAt('/tarefas')
    const again = await screen.findByRole('group', { name: 'Filtrar por espaço' })
    expect(within(again).getByRole('button', { name: 'Trabalho' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('heading', { name: 'Nada em Trabalho ainda' })).toBeInTheDocument()
  })

  it('o seletor da sidebar escolhe o espaço e volta para Todos', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/')
    await within(sidebarSpaces()).findByRole('button', { name: 'Estudos' })
    await user.click(within(sidebar()).getByRole('button', { name: /Todos os espaços/ }))
    const menu = () => within(screen.getByRole('group', { name: 'Escolher espaço' }))
    await user.click(menu().getByRole('button', { name: 'Estudos' }))
    expect(useWorkspaceFilterStore.getState().filter).toBe('w4')
    expect(within(sidebar()).getByRole('button', { name: /Espaço\s*Estudos/ })).toHaveFocus()

    await user.click(within(sidebar()).getByRole('button', { name: /Espaço\s*Estudos/ }))
    await user.click(menu().getByRole('button', { name: 'Todos os espaços' }))
    expect(useWorkspaceFilterStore.getState().filter).toBe('all')
  })

  it('espaço arquivado deixa de filtrar e o app volta a mostrar Todos', async () => {
    const user = userEvent.setup()
    seedDefaults()
    useWorkspaceFilterStore.setState({ filter: 'w3' })
    signedInAt('/espacos')
    expect(
      await within(sidebar()).findByRole('button', { name: /Espaço\s*Projetos pessoais/ }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Projetos pessoais' }))
    await user.click(screen.getByRole('button', { name: 'Arquivar' }))

    expect(within(sidebar()).getByRole('button', { name: /Todos os espaços/ })).toBeInTheDocument()
    expect(sidebarSpaceNames()).toEqual(['Pessoal', 'Trabalho', 'Estudos'])
    const archived = screen.getByRole('region', { name: 'Arquivados' })
    expect(within(archived).getByText('Projetos pessoais')).toBeInTheDocument()
    await waitFor(() => expect(workspaces().find((w) => w.id === 'w3')?.archived_at).toBeTruthy())
  })
})

describe('tela Espaços', () => {
  it('diz o que cada espaço tem dentro, sem o que já foi feito, arquivado ou apagado', async () => {
    seedDefaults()
    const item = (id: string, extra: Row = {}) => ({
      id,
      user_id: 'u1',
      workspace_id: 'w2',
      deleted_at: null,
      created_at: '2026-12-20T12:00:00Z',
      updated_at: '2026-12-20T12:00:00Z',
      ...extra,
    })
    const task = (id: string, extra: Row = {}) =>
      item(id, { title: id, status: 'todo', priority: 'medium', parent_id: null, position: 1, ...extra })
    h.db.tables.tasks = [
      task('t1'),
      task('t2', { status: 'doing' }),
      task('feita', { status: 'done', completed_at: '2026-12-21T12:00:00Z' }),
      task('passo', { parent_id: 't1' }),
      task('apagada', { deleted_at: '2026-12-21T12:00:00Z' }),
      task('de casa', { workspace_id: 'w1' }),
    ]
    h.db.tables.projects = [
      item('p1', { name: 'Site', status: 'active', archived_at: null }),
      item('p2', { name: 'Antigo', status: 'active', archived_at: '2026-12-21T12:00:00Z' }),
    ]
    h.db.tables.notes = []
    signedInAt('/espacos')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Editar Trabalho' })).toHaveAccessibleDescription(
        '2 tarefas e 1 projeto',
      ),
    )
    expect(screen.getByRole('button', { name: 'Editar Pessoal' })).toHaveAccessibleDescription('1 tarefa')
    expect(screen.getByRole('button', { name: 'Editar Estudos' })).toHaveAccessibleDescription('Vazio')
  })

  it('trocar a cor de um espaço muda a cor na sidebar', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/espacos')
    const sidebarDot = async () =>
      (await within(sidebarSpaces()).findByRole('button', { name: 'Trabalho' })).querySelector(
        '[aria-hidden="true"]',
      )
    expect(await sidebarDot()).toHaveClass('bg-accent')

    await user.click(screen.getByRole('button', { name: 'Editar Trabalho' }))
    await user.click(screen.getByRole('radio', { name: /Magenta/ }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await sidebarDot()).toHaveClass('bg-magenta')
    await waitFor(() => expect(workspaces().find((w) => w.id === 'w2')?.color).toBe('magenta'))
  })

  it('cria um espaço com id gerado no aparelho', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/espacos?novo=1')
    const name = await screen.findByLabelText('Nome')
    expect(name).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Criar espaço' }))
    expect(screen.getByText('Dê um nome ao espaço.')).toBeInTheDocument()

    await user.type(name, '  Saúde  ')
    await user.click(screen.getByRole('radio', { name: /Ciano/ }))
    await user.click(screen.getByRole('radio', { name: 'Saúde' }))
    await user.click(screen.getByRole('button', { name: 'Criar espaço' }))

    expect(await within(sidebarSpaces()).findByRole('button', { name: 'Saúde' })).toBeInTheDocument()
    await waitFor(() => expect(workspaces()).toHaveLength(5))
    const created = workspaces().at(-1) as Row
    expect(created).toMatchObject({ name: 'Saúde', color: 'cyan', icon: 'heart', position: 5 })
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('reordena com subir e descer', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/espacos')
    await user.click(await screen.findByRole('button', { name: 'Mover Trabalho para cima' }))
    expect(sidebarSpaceNames()).toEqual(['Trabalho', 'Pessoal', 'Projetos pessoais', 'Estudos'])
    expect(screen.queryByRole('button', { name: 'Mover Trabalho para cima' })).not.toBeInTheDocument()
    await waitFor(() => expect(workspaces().find((w) => w.id === 'w2')?.position).toBe(1))
  })

  it('excluir pede confirmação e faz exclusão lógica', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/espacos')
    await user.click(await screen.findByRole('button', { name: 'Editar Estudos' }))
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Excluir “Estudos”?')
    await user.click(screen.getByRole('button', { name: 'Excluir espaço' }))
    expect(sidebarSpaceNames()).toEqual(['Pessoal', 'Trabalho', 'Projetos pessoais'])
    await waitFor(() => expect(workspaces().find((w) => w.id === 'w4')?.deleted_at).toBeTruthy())
    expect(workspaces()).toHaveLength(4)
  })

  it('espaço com tarefas abertas não é excluído e a tela explica', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/espacos')
    await user.click(await screen.findByRole('button', { name: 'Editar Estudos' }))
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    h.db.failNext.workspaces = 'espaço com itens ativos'
    h.db.failHint = 'workspace_has_items'
    await user.click(screen.getByRole('button', { name: 'Excluir espaço' }))
    expect(await screen.findByText(/Esse espaço ainda tem itens dentro/)).toBeInTheDocument()
    await waitFor(() =>
      expect(sidebarSpaceNames()).toEqual(['Pessoal', 'Trabalho', 'Projetos pessoais', 'Estudos']),
    )
  })

  it('erro ao carregar mostra "Tentar de novo"', async () => {
    const user = userEvent.setup()
    seedDefaults()
    h.db.failNext.workspaces = 'falhou'
    signedInAt('/espacos')
    expect(await screen.findByText('Não deu para carregar seus espaços')).toBeInTheDocument()
    const retry = within(screen.getByRole('main')).getByRole('button', { name: 'Tentar de novo' })
    await user.click(retry)
    expect(await screen.findByRole('button', { name: 'Editar Pessoal' })).toBeInTheDocument()
  })
})

describe('preferências', () => {
  it('transparência reduzida liga o modo opaco e fica salva no perfil', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/preferencias')
    const toggle = await screen.findByRole('switch', { name: 'Transparência reduzida' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement.dataset.transparency).toBe('reduced')
    expect(localStorage.getItem('personal-os:transparency')).toBe('reduced')
    await waitFor(() => expect((profile().preferences as Row).transparency).toBe('reduced'))
    expect((profile().preferences as Row).workspaces_seeded_at).toBeTruthy()
  })

  it('fuso, início da semana e nome vão para o perfil', async () => {
    const user = userEvent.setup()
    seedDefaults()
    signedInAt('/preferencias')
    await user.selectOptions(await screen.findByLabelText('Fuso horário'), 'Europe/Lisbon')
    await user.click(screen.getByRole('radio', { name: 'Domingo' }))
    await user.type(screen.getByLabelText('Como você quer ser chamado'), 'Ana')
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
    await waitFor(() =>
      expect(profile()).toMatchObject({ timezone: 'Europe/Lisbon', week_start: 0, display_name: 'Ana' }),
    )
  })
})
