import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useCaptureStore } from '@/features/capture'
import { usePaletteStore } from '@/features/search'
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

const findNoDate = () => screen.findByRole('region', { name: /^Sem data/ })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  useCaptureStore.setState({ open: false })
  usePaletteStore.setState({ open: false })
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
})

const captureDialog = () => screen.getByRole('dialog', { name: 'Captura rápida' })

describe('captura rápida', () => {
  it('Evento: sem dia avisa e não salva; com dia e hora vai para o calendário', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('c')
    const dialog = captureDialog()
    await user.click(within(dialog).getByRole('radio', { name: 'Evento' }))
    const input = within(dialog).getByRole('textbox', { name: 'O que vai acontecer e quando?' })
    expect(input).toHaveFocus()

    await user.type(input, 'Dentista')
    expect(within(dialog).getByText('! Falta o dia')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /Criar evento/ })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Amanhã' }))
    expect(input).toHaveValue('Dentista amanhã')
    expect(input).toHaveFocus()
    expect(within(dialog).getByText('Amanhã, 20 dez, dia inteiro')).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'Dentista 14/1 das 15h às 16h30 #trabalho{Enter}')
    expect(screen.queryByRole('dialog', { name: 'Captura rápida' })).not.toBeInTheDocument()
    expect(screen.getByText('Evento criado')).toBeInTheDocument()
    expect(screen.getByText(/Trabalho · 14 jan 2027 · 15:00 às 16:30$/)).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.events).toHaveLength(1))
    const event = h.db.tables.events?.[0] as Row
    expect(event).toMatchObject({
      title: 'Dentista',
      workspace_id: 'w2',
      all_day: false,
      starts_at: '2027-01-14T18:00:00.000Z',
      ends_at: '2027-01-14T19:30:00.000Z',
    })

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(router.state.location.pathname).toBe('/agenda')
    expect(new URLSearchParams(router.state.location.search).get('evento')).toBe(event.id)
  })

  it('Evento: sem hora vale o dia inteiro, sem fim dura uma hora e pode virar a noite', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    const capture = async (text: string) => {
      await user.keyboard('c')
      await user.click(within(captureDialog()).getByRole('radio', { name: 'Evento' }))
      await user.type(within(captureDialog()).getByRole('textbox'), `${text}{Enter}`)
      ;(document.activeElement as HTMLElement | null)?.blur()
    }
    await capture('Folga seg')
    await capture('Treino seg 19h')
    await capture('Festa sáb 22h às 2h')
    await waitFor(() => expect(h.db.tables.events).toHaveLength(3))
    expect(h.db.tables.events).toMatchObject([
      { title: 'Folga', all_day: true, starts_on: '2026-12-21', ends_on: '2026-12-21' },
      { title: 'Treino', starts_at: '2026-12-21T22:00:00.000Z', ends_at: '2026-12-21T23:00:00.000Z' },
      { title: 'Festa', starts_at: '2026-12-20T01:00:00.000Z', ends_at: '2026-12-20T05:00:00.000Z' },
    ])
  })

  it('C abre, Enter cria com o que foi entendido e o aviso oferece Desfazer e Abrir', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('c')
    const dialog = captureDialog()
    const input = within(dialog).getByRole('textbox', { name: 'O que precisa ser feito?' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('')

    await user.type(input, 'Revisar proposta da Sálvia amanhã 10h #trabalho !alta')
    const understood = within(dialog).getByRole('group', { name: 'O que foi entendido' })
    expect(within(understood).getByText('Revisar proposta da Sálvia')).toBeInTheDocument()
    expect(within(understood).getByText('Amanhã, 20 dez · 10:00')).toBeInTheDocument()
    expect(within(understood).getByText('Trabalho')).toBeInTheDocument()
    expect(within(understood).getByText('↑ Alta')).toBeInTheDocument()

    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog', { name: 'Captura rápida' })).not.toBeInTheDocument()
    expect(screen.getByText('Tarefa criada')).toBeInTheDocument()
    expect(screen.getByText(/Trabalho · amanhã, 20 dez · 10:00/)).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(1))
    const row = h.db.tables.tasks?.[0] as Row
    expect(row).toMatchObject({
      title: 'Revisar proposta da Sálvia',
      workspace_id: 'w2',
      priority: 'high',
      // 10:00 em São Paulo = 13:00 UTC.
      due_at: '2026-12-20T13:00:00.000Z',
      has_time: true,
    })

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(router.state.location.pathname).toBe('/tarefas')
    expect(router.state.location.search).toBe(`?tarefa=${String(row.id)}`)
  })

  it('Desfazer apaga a tarefa recém-criada', async () => {
    const user = userEvent.setup()
    signedInAt('/tarefas')
    await screen.findByRole('heading', { name: 'O que você precisa fazer?' })
    await user.keyboard('c')
    await user.type(within(captureDialog()).getByRole('textbox'), 'Comprar café{Enter}')
    expect(await within(await findNoDate()).findByText('Comprar café')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(h.db.tables.tasks?.[0]?.deleted_at).toBeTruthy())
    expect(await screen.findByRole('heading', { name: 'O que você precisa fazer?' })).toBeInTheDocument()
  })

  it('o × desfaz a leitura e a palavra volta ao título', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('c')
    const dialog = captureDialog()
    await user.type(within(dialog).getByRole('textbox'), 'Ler capítulo 3 sex')
    const understood = within(dialog).getByRole('group', { name: 'O que foi entendido' })
    expect(within(understood).getByText('Ler capítulo 3')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Remover data' }))
    expect(within(understood).getByText('Ler capítulo 3 sex')).toBeInTheDocument()
    expect(within(understood).queryByText(/dez/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Salvar tarefa' }))
    await waitFor(() =>
      expect(h.db.tables.tasks?.[0]).toMatchObject({ title: 'Ler capítulo 3 sex', due_at: null }),
    )
  })

  it('sem # vai para o espaço filtrado; tag desconhecida fica no título', async () => {
    const user = userEvent.setup()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('c')
    const dialog = captureDialog()
    expect(within(dialog).getByText('Trabalho', { selector: 'strong' })).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox'), 'Comprar café #mercado{Enter}')
    await waitFor(() =>
      expect(h.db.tables.tasks?.[0]).toMatchObject({ title: 'Comprar café #mercado', workspace_id: 'w2' }),
    )
  })

  it('C não abre a captura enquanto se digita em outro campo', async () => {
    const user = userEvent.setup()
    signedInAt('/preferencias')
    const name = await screen.findByLabelText('Como você quer ser chamado')
    await user.type(name, 'c')
    expect(screen.queryByRole('dialog', { name: 'Captura rápida' })).not.toBeInTheDocument()
  })

  it('botão central do celular abre a captura e Fechar devolve', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.click(screen.getByRole('button', { name: 'Captura rápida' }))
    const dialog = captureDialog()
    await user.click(within(dialog).getByRole('button', { name: 'Fechar captura rápida' }))
    expect(screen.queryByRole('dialog', { name: 'Captura rápida' })).not.toBeInTheDocument()
  })
})

const palette = () => screen.getByRole('dialog', { name: 'Command palette' })
const options = () => within(palette()).getAllByRole('option')
const selectedOption = () => within(palette()).getByRole('option', { selected: true })

describe('command palette', () => {
  it('Ctrl K abre com ações, navegação e recentes', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    const dialog = palette()
    expect(within(dialog).getByRole('combobox', { name: 'Buscar ou executar um comando' })).toHaveFocus()
    expect(within(dialog).getByRole('group', { name: 'Ações rápidas' })).toBeInTheDocument()
    expect(within(dialog).getByRole('group', { name: 'Ir para' })).toBeInTheDocument()
    expect(selectedOption()).toHaveTextContent('Nova tarefa')
    expect(within(dialog).getByText('Todos os espaços')).toBeInTheDocument()
  })

  it('acha eventos, os próximos primeiro, e abre no calendário', async () => {
    const event = (id: string, title: string, starts_at: string) => ({
      id,
      user_id: 'u1',
      workspace_id: 'w1',
      title,
      all_day: false,
      starts_at,
      ends_at: starts_at,
      starts_on: null,
      ends_on: null,
      location: 'Clínica São José',
      notes: '',
      deleted_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    })
    h.db.tables.events = [
      event('passado', 'Dentista antigo', '2026-12-01T13:00:00.000Z'),
      event('longe', 'Dentista em janeiro', '2027-01-20T13:00:00.000Z'),
      event('perto', 'Dentista', '2026-12-28T13:00:00.000Z'),
    ]
    const user = userEvent.setup()
    const { router } = signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('clinica sao jose')
    const group = await within(palette()).findByRole('group', { name: 'Eventos' })
    const found = within(group).getAllByRole('option')
    expect(found.map((o) => o.textContent?.match(/Dentista( antigo| em janeiro)?/)?.[0])).toEqual([
      'Dentista',
      'Dentista em janeiro',
      'Dentista antigo',
    ])
    expect(found[0]).toHaveTextContent('Evento · Pessoal · 28 dez, 10:00')
    await user.click(found[0] as HTMLElement)
    expect(router.state.location.pathname).toBe('/agenda')
    expect(router.state.location.search).toBe('?dia=2026-12-28&evento=perto')
  })

  it('busca sem acento, setas e Enter abrem a tarefa', async () => {
    const user = userEvent.setup()
    addTask({
      id: 'salvia',
      title: 'Revisar proposta da Sálvia',
      workspace_id: 'w2',
      due_at: day('2026-12-19'),
    })
    addTask({ title: 'Outra coisa' })
    const { router } = signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('salvia')
    const tasksGroup = await within(palette()).findByRole('group', { name: 'Tarefas' })
    expect(within(tasksGroup).getByRole('option')).toHaveTextContent('Revisar proposta da Sálvia')
    expect(within(tasksGroup).getByRole('option')).toHaveTextContent('Tarefa · Trabalho · hoje')
    expect(selectedOption()).toHaveTextContent('Criar tarefa “salvia”')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(router.state.location.pathname).toBe('/tarefas')
    expect(router.state.location.search).toBe('?tarefa=salvia')
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument()
    // Fica nos recentes.
    await user.keyboard('{Control>}k{/Control}')
    expect(within(palette()).getByRole('group', { name: 'Recentes' })).toHaveTextContent(
      'Revisar proposta da Sálvia',
    )
  })

  it('Tab troca o filtro e Esc limpa antes de fechar', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('{Tab}')
    expect(within(palette()).getByRole('button', { name: 'Ações' })).toHaveAttribute('aria-pressed', 'true')
    expect(options().map((o) => o.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Nova tarefa')]),
    )
    expect(options().some((o) => o.textContent?.includes('Dashboard'))).toBe(false)
    await user.keyboard('{Tab}')
    expect(within(palette()).getByRole('button', { name: 'Navegar' })).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('xyz')
    expect(within(palette()).getByText('Nada encontrado para “xyz”')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(within(palette()).getByRole('combobox')).toHaveValue('')
    expect(within(palette()).getByRole('button', { name: 'Tudo' })).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument()
  })

  it('"Criar tarefa" cria pelo texto da busca', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('Pagar boleto amanhã #pessoal{Enter}')
    await waitFor(() =>
      expect(h.db.tables.tasks?.[0]).toMatchObject({
        title: 'Pagar boleto',
        workspace_id: 'w1',
        due_at: '2026-12-20T00:00:00.000Z',
      }),
    )
    expect(screen.getByText('Tarefa criada')).toBeInTheDocument()
  })

  it('"Nova tarefa" abre a captura e G T navega', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}{Enter}')
    expect(captureDialog()).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(within(captureDialog()).getByRole('button', { name: 'Fechar captura rápida' }))
    await user.keyboard('gt')
    expect(router.state.location.pathname).toBe('/tarefas')
  })
})
