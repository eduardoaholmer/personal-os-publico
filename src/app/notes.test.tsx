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

const T1 = '11111111-1111-4111-8111-111111111111'
const N1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const N2 = 'aaaaaaaa-0000-4000-8000-000000000002'

function addNote(patch: Row): Row {
  const row = {
    id: N1,
    user_id: 'u1',
    workspace_id: 'w2',
    folder_id: null,
    title: 'Ata do kickoff',
    content: '## Objetivo\n\nEntender o cliente.',
    tags: ['reunião'],
    favorite: false,
    deleted_at: null,
    created_at: '2026-12-17T17:00:00.000Z',
    updated_at: '2026-12-17T17:00:00.000Z',
    ...patch,
  }
  ;(h.db.tables.notes ??= []).push(row)
  return row
}

/** sync_note_links de verdade, em memória. */
function registerLinksRpc() {
  h.db.tables.entity_links = []
  h.db.rpc.sync_note_links = ({ p_note_id, p_links }) => {
    const links = p_links as Array<{ type: string; id: string }>
    h.db.tables.entity_links = [
      ...(h.db.tables.entity_links ?? []).filter((l) => l.source_id !== p_note_id),
      ...links.map((l) => ({
        id: `${String(p_note_id)}:${l.id}`,
        user_id: 'u1',
        source_type: 'note',
        source_id: p_note_id,
        target_type: l.type,
        target_id: l.id,
        created_at: NOW.toISOString(),
        updated_at: NOW.toISOString(),
      })),
    ]
    return null
  }
}

type User = ReturnType<typeof userEvent.setup>

/** No celular (o tamanho dos testes), o modo Markdown fica no menu da nota. */
async function toMarkdown(user: User) {
  await findTitle()
  await user.click(screen.getByRole('button', { name: 'Mais opções da nota' }))
  await user.click(screen.getByRole('button', { name: 'Ver em Markdown' }))
  return screen.getByRole('textbox', { name: 'Conteúdo em Markdown' })
}

/** O editor é carregado sob demanda (pedaço próprio): com a máquina ocupada, pode passar de 1 s. */
const findTitle = () => screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })

describe('anotações', () => {
  beforeEach(() => {
    h.db.tables.notes = []
    h.db.tables.note_folders = []
    h.db.tables.projects = []
    h.db.tables.milestones = []
    registerLinksRpc()
  })

  it('lista, abre e salva sozinho com o estado visível', async () => {
    const user = userEvent.setup()
    addNote({})
    signedInAt('/anotacoes')
    const wall = await screen.findByRole('region', { name: 'Mural' })
    expect(within(wall).getByText('Entender o cliente.')).toBeInTheDocument()
    await user.click(within(wall).getByRole('link', { name: 'Ata do kickoff' }))
    expect(await findTitle()).toHaveValue('Ata do kickoff')

    const md = await toMarkdown(user)
    expect(md).toHaveValue('## Objetivo\n\nEntender o cliente.')
    await user.type(md, ' Prazo curto.')
    expect(screen.getByText('Salvo no aparelho')).toBeInTheDocument()
    expect(localStorage.getItem(`personal-os:nota:${N1}`)).toContain('Prazo curto.')
    await waitFor(
      () => expect(h.db.tables.notes?.[0]?.content).toBe('## Objetivo\n\nEntender o cliente. Prazo curto.'),
      {
        timeout: 3000,
      },
    )
    expect(await screen.findByText(/Salvo · há/)).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(`personal-os:nota:${N1}`)).toBeNull())
  })

  it('fechar a aba no meio da digitação não perde texto', async () => {
    const user = userEvent.setup()
    addNote({})
    // Cada tecla grava o rascunho no aparelho na hora, antes da pausa do autosave.
    const first = signedInAt(`/anotacoes/${N1}`)
    const md = await toMarkdown(user)
    await user.type(md, ' Texto novo')
    expect(localStorage.getItem(`personal-os:nota:${N1}`)).toContain('Texto novo')
    first.unmount()
    // (No jsdom a gravação de saída ainda roda; espera para não cruzar com o cenário abaixo.)
    await waitFor(() => expect(h.db.tables.notes?.[0]?.content).toContain('Texto novo'))

    // A aba fechou antes de o servidor receber: o servidor ficou com a versão antiga.
    h.db.tables.notes = []
    addNote({})
    localStorage.setItem(
      `personal-os:nota:${N1}`,
      JSON.stringify({
        title: 'Ata do kickoff',
        content: '## Objetivo\n\nEntender o cliente. Texto novo',
        savedAt: new Date(NOW.getTime() + 30_000).toISOString(),
      }),
    )
    vi.setSystemTime(new Date(NOW.getTime() + 60_000))
    signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    // Reabrir mostra o rascunho e manda para o servidor.
    await waitFor(() => expect(h.db.tables.notes?.[0]?.content).toContain('Texto novo'), { timeout: 3000 })
    const md2 = await toMarkdown(user)
    expect(md2).toHaveValue('## Objetivo\n\nEntender o cliente. Texto novo')
  })

  it('rascunho mais velho que o servidor é descartado', async () => {
    addNote({ updated_at: '2026-12-19T12:00:00.000Z', content: 'Versão do servidor' })
    localStorage.setItem(
      `personal-os:nota:${N1}`,
      JSON.stringify({
        title: 'Ata do kickoff',
        content: 'Rascunho antigo',
        savedAt: '2026-12-18T12:00:00.000Z',
      }),
    )
    const user = userEvent.setup()
    signedInAt(`/anotacoes/${N1}`)
    const md = await toMarkdown(user)
    expect(md).toHaveValue('Versão do servidor')
  })

  it('vínculo criado na nota aparece no painel de detalhes da tarefa', async () => {
    const user = userEvent.setup()
    addTask({ id: T1, title: 'Revisar proposta', workspace_id: 'w2' })
    addNote({})
    const { router } = signedInAt(`/anotacoes/${N1}`)
    const md = await toMarkdown(user)
    // [[ é o escape do user-event para um colchete literal.
    await user.type(md, ` Ver [[Revisar proposta](tarefa:${T1})`)
    await waitFor(() => expect(h.db.tables.entity_links).toHaveLength(1), { timeout: 3000 })
    expect(h.db.tables.entity_links?.[0]).toMatchObject({ source_id: N1, target_type: 'task', target_id: T1 })
    const links = screen.getByRole('region', { name: 'Ligações' })
    expect(within(links).getByRole('link', { name: /Revisar proposta\s*Sem data/ })).toHaveAttribute(
      'href',
      `/tarefas?tarefa=${T1}`,
    )

    await act(() => router.navigate(`/tarefas?tarefa=${T1}`))
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    const mentions = await within(panel).findByRole('region', { name: 'Mencionada em' })
    expect(within(mentions).getByRole('link', { name: /Ata do kickoff/ })).toHaveAttribute(
      'href',
      `/anotacoes/${N1}`,
    )
  })

  it('nota que cita outra aparece em "Citada em" da citada', async () => {
    addNote({
      id: N2,
      title: 'Decisões',
      content: `Ver [Ata](nota:${N1})`,
      updated_at: '2026-12-18T10:00:00Z',
    })
    addNote({})
    h.db.tables.entity_links = [
      {
        id: 'l1',
        user_id: 'u1',
        source_type: 'note',
        source_id: N2,
        target_type: 'note',
        target_id: N1,
        created_at: '',
        updated_at: '',
      },
    ]
    signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    const links = screen.getByRole('region', { name: 'Ligações' })
    expect(within(links).getByRole('heading', { name: 'Citada em' })).toBeInTheDocument()
    expect(within(links).getByRole('link', { name: /Decisões/ })).toHaveAttribute('href', `/anotacoes/${N2}`)
  })

  it('nova anotação entra na pasta escolhida e o título salva', async () => {
    const user = userEvent.setup()
    h.db.tables.note_folders = [
      {
        id: 'f1',
        user_id: 'u1',
        workspace_id: 'w2',
        name: 'Reuniões',
        position: 1,
        deleted_at: null,
        created_at: '',
        updated_at: '',
      },
    ]
    addNote({ workspace_id: 'w1' })
    signedInAt('/anotacoes?pasta=f1')
    await user.click(await screen.findByRole('button', { name: 'Nota' }))
    const title = await findTitle()
    expect(title).toHaveFocus()
    await waitFor(() => expect(h.db.tables.notes).toHaveLength(2))
    expect(h.db.tables.notes?.[1]).toMatchObject({ workspace_id: 'w2', folder_id: 'f1' })
    await user.type(title, 'Reunião semanal')
    await waitFor(() => expect(h.db.tables.notes?.[1]?.title).toBe('Reunião semanal'), { timeout: 3000 })
  })

  it('lixeira: sai do mural, e volta de lá ou pelo endereço da nota', async () => {
    const user = userEvent.setup()
    addNote({})
    addNote({ id: N2, title: 'Decisões' })
    const { router } = signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    await user.click(screen.getByRole('button', { name: 'Mais opções da nota' }))
    await user.click(screen.getByRole('button', { name: 'Mover para a lixeira' }))
    await waitFor(() => expect(h.db.tables.notes?.[0]?.deleted_at).toBeTruthy())
    expect(await screen.findByRole('heading', { level: 1, name: 'Anotações 1' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/anotacoes')
    await user.click(screen.getByRole('button', { name: 'Na lixeira 1' }))
    await user.click(screen.getByRole('button', { name: 'Restaurar Ata do kickoff' }))
    await waitFor(() => expect(h.db.tables.notes?.[0]?.deleted_at).toBeNull())

    ;(h.db.tables.notes?.[0] as Row).deleted_at = NOW.toISOString()
    await act(() => router.navigate('/'))
    signedInAt(`/anotacoes/${N1}`)
    expect(await screen.findByText('Esta anotação está na lixeira.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Restaurar' }))
    expect(await findTitle()).toHaveValue('Ata do kickoff')
  })

  it('folha em branco: a primeira linha é o título, sair dela guarda e dá para desfazer', async () => {
    const user = userEvent.setup()
    signedInAt('/anotacoes')
    expect(await screen.findByRole('heading', { name: 'Comece por uma linha' })).toBeInTheDocument()
    const sheet = screen.getByRole('textbox', { name: 'Escrever uma nota nova' })
    await user.type(sheet, '# Lista da feira{Enter}[[] Banana{Enter}- Peixe')
    await user.click(screen.getByRole('heading', { level: 1 }))
    await waitFor(() => expect(h.db.tables.notes).toHaveLength(1))
    expect(h.db.tables.notes?.[0]).toMatchObject({
      title: 'Lista da feira',
      content: '- [ ] Banana\n- Peixe',
      workspace_id: 'w1',
    })
    expect(await screen.findByRole('heading', { level: 2, name: 'Lista da feira' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Escrever uma nota nova' })).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByRole('heading', { name: 'Comece por uma linha' })).toBeInTheDocument()
  })

  it('nota aberta e deixada em branco não fica no mural', async () => {
    const user = userEvent.setup()
    addNote({})
    signedInAt('/anotacoes')
    await user.click(await screen.findByRole('button', { name: 'Nota' }))
    await findTitle()
    // Com a nota aberta, a formatação está no lugar do menu de baixo.
    expect(screen.getByRole('toolbar', { name: 'Formatação' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Captura rápida' })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: 'Anotações' }).at(-1) as HTMLElement)
    expect(await screen.findByRole('button', { name: 'Captura rápida' })).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.notes?.[1]?.deleted_at).toBeTruthy())
    expect(screen.getByRole('heading', { level: 1, name: 'Anotações 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Na lixeira/ })).not.toBeInTheDocument()
  })

  it('mural: o item que só existe na nota vira tarefa, com a data que estava nele', async () => {
    const user = userEvent.setup()
    const content = '- [x] Fechar as cores\n- [ ] Pedir a senha amanhã\n- [ ] Comprar tinta'
    addNote({ content })
    addNote({ id: N2, title: 'Antiga', content: '- [ ] Esquecido', updated_at: '2026-10-01T12:00:00Z' })
    signedInAt('/anotacoes')
    const loose = await screen.findByRole('region', { name: 'Em aberto só nas notas' })
    // Só conta o que foi mexido nos últimos 30 dias.
    expect(loose).toHaveTextContent('2 itens em aberto só nas notas')
    await user.click(within(loose).getByRole('button', { name: /^Virar tarefa.*Pedir a senha/ }))
    expect(await screen.findByText('Virou tarefa para amanhã.')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(1))
    const task = h.db.tables.tasks?.[0] as Row
    expect(task).toMatchObject({ title: 'Pedir a senha', workspace_id: 'w2' })
    expect(task.due_at).toBe('2026-12-20T00:00:00.000Z')
    await waitFor(() =>
      expect(h.db.tables.notes?.[0]?.content).toContain(`[Pedir a senha amanhã](tarefa:${String(task.id)})`),
    )
    expect(loose).toHaveTextContent('1 item em aberto só nas notas')

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(h.db.tables.notes?.[0]?.content).toBe(content))
    expect(h.db.tables.tasks?.[0]?.deleted_at).toBeTruthy()
  })

  it('marcar o item conclui a tarefa, e concluir a tarefa marca o item', async () => {
    const user = userEvent.setup()
    addTask({ id: T1, title: 'Mandar as fotos', workspace_id: 'w2', due_at: '2026-12-19T00:00:00.000Z' })
    addNote({ content: `- [ ] [Mandar as fotos](tarefa:${T1})\n- [ ] Pedir a senha` })
    const { router } = signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    const box = await screen.findByRole('checkbox', { name: 'Concluir a tarefa: Mandar as fotos' })
    expect(screen.getByRole('button', { name: /^Prazo: hoje/ })).toBeInTheDocument()
    await user.click(box)
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.completed_at).toBeTruthy())
    expect(screen.getByText('Tarefa concluída, aqui e em Tarefas.')).toBeInTheDocument()
    await waitFor(
      () => expect(h.db.tables.notes?.[0]?.content).toContain(`- [x] [Mandar as fotos](tarefa:${T1})`),
      { timeout: 3000 },
    )

    // Reaberta em Tarefas, ela volta aberta na nota, mesmo com o texto ainda dizendo "[x]".
    await act(() => router.navigate('/tarefas'))
    ;(h.db.tables.tasks?.[0] as Row).completed_at = null
    ;(h.db.tables.tasks?.[0] as Row).status = 'todo'
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.completed_at).toBeNull())
    await act(() => router.navigate(`/anotacoes/${N1}`))
    expect(
      await screen.findByRole('checkbox', { name: 'Concluir a tarefa: Mandar as fotos' }, { timeout: 5000 }),
    ).not.toBeChecked()
  })

  it('na nota: os itens viram tarefa de uma vez, e desfazer devolve o texto', async () => {
    const user = userEvent.setup()
    addNote({ content: '- [ ] Pedir a senha\n- [ ] Comprar tinta amanhã' })
    signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    await user.click(screen.getByRole('button', { name: 'Criar as 2 tarefas' }))
    expect(await screen.findByText('2 tarefas criadas.')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(2))
    expect(h.db.tables.tasks?.map((t) => t.title)).toEqual(['Pedir a senha', 'Comprar tinta'])
    expect(screen.queryByRole('region', { name: 'Em aberto nesta nota' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Prazo: amanhã/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(
      () => expect(h.db.tables.notes?.[0]?.content).toBe('- [ ] Pedir a senha\n- [ ] Comprar tinta amanhã'),
      { timeout: 3000 },
    )
    expect(h.db.tables.tasks?.every((t) => t.deleted_at)).toBe(true)
  })

  it('apagar a tarefa devolve um item comum, que pode virar tarefa de novo', async () => {
    const user = userEvent.setup()
    addTask({ id: T1, title: 'Mandar as fotos', deleted_at: '2026-12-18T00:00:00.000Z' })
    addNote({ content: `- [ ] [Mandar as fotos](tarefa:${T1})` })
    signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    await user.click(await screen.findByRole('button', { name: 'Virar tarefa: Mandar as fotos' }))
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(2))
    const id = String(h.db.tables.tasks?.[1]?.id)
    await waitFor(
      () => expect(h.db.tables.notes?.[0]?.content).toBe(`- [ ] [Mandar as fotos](tarefa:${id})`),
      { timeout: 3000 },
    )
  })

  it('no Markdown, trocar a marca vale para a tarefa', async () => {
    const user = userEvent.setup()
    addTask({ id: T1, title: 'Mandar as fotos', workspace_id: 'w2' })
    addNote({ content: `- [ ] [Mandar as fotos](tarefa:${T1})` })
    signedInAt(`/anotacoes/${N1}`)
    const md = await toMarkdown(user)
    await user.clear(md)
    await user.type(md, `- [[x] [[Mandar as fotos](tarefa:${T1})`)
    expect(h.db.tables.tasks?.[0]?.completed_at).toBeNull()
    await user.tab()
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.completed_at).toBeTruthy())
  })

  it('pasta: criar, renomear e apagar sem perder as notas', async () => {
    const user = userEvent.setup()
    addNote({})
    signedInAt('/anotacoes')
    const show = await screen.findByRole('group', { name: 'Mostrar' })
    await user.click(within(show).getByRole('button', { name: 'Nova pasta' }))
    const card = screen.getByRole('dialog', { name: 'Nova pasta' })
    await user.click(within(card).getByRole('button', { name: 'Criar pasta' }))
    expect(within(card).getByText('! Dê um nome à pasta')).toBeInTheDocument()
    await user.type(within(card).getByRole('textbox', { name: 'Nome da pasta' }), 'Atas')
    await user.click(within(card).getByRole('button', { name: 'Trabalho' }))
    await user.click(within(card).getByRole('button', { name: 'Criar pasta' }))
    await waitFor(() => expect(h.db.tables.note_folders).toHaveLength(1))
    expect(h.db.tables.note_folders?.[0]).toMatchObject({ name: 'Atas', workspace_id: 'w2' })
    expect(await within(show).findByRole('button', { name: 'Atas 0' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(within(show).getByRole('button', { name: 'Editar a pasta Atas' }))
    const name = screen.getByRole('textbox', { name: 'Nome da pasta' })
    await user.clear(name)
    await user.type(name, 'Reuniões{Enter}')
    expect(await within(show).findByRole('button', { name: 'Reuniões 0' })).toBeInTheDocument()

    await user.click(within(show).getByRole('button', { name: 'Editar a pasta Reuniões' }))
    await user.click(screen.getByRole('button', { name: 'Apagar pasta' }))
    await waitFor(() => expect(h.db.tables.note_folders?.[0]?.deleted_at).toBeTruthy())
    expect(await screen.findByRole('link', { name: 'Ata do kickoff' })).toBeInTheDocument()
  })

  it('onde ela fica e etiquetas mudam pela página da nota', async () => {
    const user = userEvent.setup()
    addNote({})
    signedInAt(`/anotacoes/${N1}`)
    await findTitle()
    await user.click(screen.getByRole('button', { name: /^Fica em:\s*Trabalho$/ }))
    const where = screen.getByRole('dialog', { name: 'Onde ela fica' })
    const home = within(where).getByRole('region', { name: 'Pessoal' })
    await user.click(within(home).getByRole('button', { name: 'Sem pasta' }))
    await waitFor(() => expect(h.db.tables.notes?.[0]?.workspace_id).toBe('w1'))
    await user.click(within(where).getByRole('button', { name: 'Fechar' }))

    await user.click(screen.getByRole('button', { name: '+ Etiqueta' }))
    await user.type(screen.getByRole('textbox', { name: 'Nova etiqueta' }), '#Kickoff{Enter}')
    await waitFor(() => expect(h.db.tables.notes?.[0]?.tags).toEqual(['reunião', 'kickoff']))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Etiquetas' })).getByRole('button', { name: '#reunião' }),
    )
    await waitFor(() => expect(h.db.tables.notes?.[0]?.tags).toEqual(['kickoff']))
  })

  it('captura rápida cria uma nota', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('c')
    const dialog = screen.getByRole('dialog', { name: 'Captura rápida' })
    await user.click(within(dialog).getByRole('radio', { name: 'Nota' }))
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Sobre o que é a nota?' }),
      'Ideias amanhã para o site #trabalho{Enter}',
    )
    await waitFor(() => expect(h.db.tables.notes).toHaveLength(1))
    expect(h.db.tables.notes?.[0]).toMatchObject({ title: 'Ideias amanhã para o site', workspace_id: 'w2' })
    expect(await screen.findByText('Nota criada')).toBeInTheDocument()
  })

  it('a busca ⌘K encontra notas pelo conteúdo, sem acento', async () => {
    const user = userEvent.setup()
    addNote({ content: 'Discovery de duas semanas antes do orçamento.' })
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    const palette = screen.getByRole('dialog', { name: 'Command palette' })
    await user.type(within(palette).getByRole('combobox'), 'orcamento')
    const option = await within(palette).findByRole('option', { name: /Ata do kickoff/ })
    await user.click(option)
    expect(await findTitle()).toHaveValue('Ata do kickoff')
  })
})
