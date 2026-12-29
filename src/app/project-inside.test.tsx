import { type Session } from '@supabase/supabase-js'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addMilestone, addTask, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

/** Quarta, 23 dez 2026, 15:00 em São Paulo. */
const NOW = new Date('2026-12-23T18:00:00Z')
const noon = (day: string) => `2026-12-${day}T15:00:00.000Z`
type Row = Record<string, unknown>

let restore = () => {}
let seq = 0

function addDecision(patch: Row): Row {
  seq += 1
  const row = {
    id: `d${seq}`,
    user_id: 'u1',
    project_id: 'p1',
    milestone_id: null,
    question: `Dúvida ${seq}`,
    options: [],
    choice: null,
    reason: '',
    due_on: null,
    decided_at: null,
    deleted_at: null,
    created_at: noon('20'),
    updated_at: noon('20'),
    ...patch,
  }
  ;(h.db.tables.project_decisions ??= []).push(row)
  return row
}
const decisions = () => h.db.tables.project_decisions ?? []
const saved = (table: string, id: unknown) => h.db.tables[table]?.find((row) => row.id === id)

async function open(view: string, name = 'Site novo') {
  const app = renderApp(`/projetos/p1${view}`)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  await screen.findByRole('heading', { level: 1, name }, { timeout: 4000 })
  return app
}
const tab = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Ver o projeto como' })).getByRole('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  restore = wideScreen()
  seq = 0
  h.db = createFakeDb()
  seedCalendar(h.db)
  for (const table of ['notes', 'note_folders', 'entity_links', 'project_decisions', 'project_files'])
    h.db.tables[table] = []
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useWorkspaceFilterStore.setState({ filter: 'all' })
})
afterEach(() => {
  restore()
  vi.useRealTimers()
})

/** Três feitas em 13 dias: uma a cada 4 dias e pouco. */
function withPace() {
  const first = addMilestone(h.db, { name: 'Layout', completed_at: noon('19') })
  const next = addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
  for (const day of ['11', '15', '20'])
    addTask(h.db, {
      project_id: 'p1',
      milestone_id: first.id,
      status: 'done',
      completed_at: noon(day),
      created_at: noon('10'),
    })
  for (const title of ['Domínio', 'Textos'])
    addTask(h.db, {
      project_id: 'p1',
      milestone_id: next.id,
      title,
      due_at: '2026-12-27T00:00:00Z',
      created_at: noon('10'),
    })
  Object.assign(h.db.tables.projects?.[0] ?? {}, { created_at: noon('10') })
  return next
}

describe('as quatro formas de ver', () => {
  it('a aba fica no endereço, e o quadro continua o começo', async () => {
    addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
    addTask(h.db, { project_id: 'p1', title: 'Domínio' })
    addDecision({})
    const { router } = await open('')
    expect(tab(/^Quadro 1$/)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(tab(/^Decisões 1 aberta$/))
    expect(router.state.location.search).toBe('?ver=decisoes')
    expect(screen.getByRole('region', { name: 'Decisões' })).toBeInTheDocument()
    await userEvent.click(tab(/^Quadro/))
    expect(router.state.location.search).toBe('')
  })

  it('escolher um marco em Documentos leva ao quadro dele', async () => {
    const m = addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
    const { router } = await open('?ver=documentos')
    await userEvent.click(await screen.findByRole('button', { name: /^No ar/ }))
    expect(router.state.location.search).toBe(`?marco=${m.id as string}`)
    expect(screen.getByRole('region', { name: 'Quadro' })).toBeInTheDocument()
  })
})

describe('roadmap', () => {
  it('compara cada marco com o ritmo, e a data só muda quando a pessoa aceita', async () => {
    const next = withPace()
    await open('?ver=roadmap')
    const road = screen.getByRole('region', { name: 'Roadmap' })
    expect(await within(road).findByText('! No seu ritmo, passa 4 dias.')).toBeInTheDocument()
    expect(within(road).getByText('no seu ritmo, 1 jan')).toBeInTheDocument()
    expect(saved('milestones', next.id)?.due_on).toBe('2026-12-28')

    await userEvent.click(within(road).getByRole('button', { name: /Mudar para 1 jan/ }))
    await waitFor(() => expect(saved('milestones', next.id)?.due_on).toBe('2027-01-01'))
    expect(await within(road).findByText(/Cabe/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(saved('milestones', next.id)?.due_on).toBe('2026-12-28'))
  })

  it('com menos de três feitas ainda não há ritmo: diz quanto falta, sem prever', async () => {
    const next = addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
    addTask(h.db, { project_id: 'p1', milestone_id: next.id, title: 'Domínio' })
    await open('?ver=roadmap')
    const road = screen.getByRole('region', { name: 'Roadmap' })
    expect(await within(road).findByText(/1 tarefa para 5 dias/)).toBeInTheDocument()
    expect(within(road).queryByText(/ritmo, \d/)).not.toBeInTheDocument()
  })

  it('o marco abre o cartão dele, e a decisão leva à aba', async () => {
    withPace()
    addDecision({ question: 'Onde hospedar?', due_on: '2026-12-26' })
    const { router } = await open('?ver=roadmap')
    const road = screen.getByRole('region', { name: 'Roadmap' })
    await userEvent.click(within(road).getByRole('button', { name: /^No ar 28 dez, em 5 dias/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Concluir marco')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(await within(road).findByRole('button', { name: /Onde hospedar\?/ }))
    expect(router.state.location.search).toBe('?ver=decisoes')
  })

  it('no celular, os marcos descem com hoje no meio', async () => {
    restore()
    restore = () => {}
    withPace()
    await open('?ver=roadmap')
    const list = await screen.findByRole('list', { name: 'Do começo do projeto ao último marco' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringMatching(/^Layout✓ 19 dez · 3 tarefas$/),
      'hoje',
      expect.stringMatching(/^No ar28 dez\. 2 tarefas para 5 dias\. !\sNo seu ritmo, passa 4 dias\./),
    ])
  })

  it('sem marcos, explica e cria o primeiro', async () => {
    addMilestone(h.db, { deleted_at: noon('20') })
    await open('?ver=roadmap')
    expect(await screen.findByText('A estrada começa no primeiro marco')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Criar marco' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('decisões', () => {
  beforeEach(() => {
    addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
  })
  const area = () => screen.getByRole('region', { name: 'Decisões' })
  const options = () =>
    within(within(area()).getByRole('list', { name: 'Opções' }))
      .queryAllByRole('button', { pressed: false })
      .map((b) => b.textContent)

  it('da pergunta à escolha: opções, o porquê opcional e "Desfazer"', async () => {
    const user = userEvent.setup()
    await open('?ver=decisoes')
    expect(await screen.findByText('Nenhuma decisão ainda')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Nova decisão' }), 'Onde hospedar?{Enter}')
    expect(within(area()).getByRole('heading', { name: 'Onde hospedar?' })).toBeInTheDocument()
    const option = screen.getByRole('textbox', { name: 'Nova opção' })
    await waitFor(() => expect(option).toHaveFocus())
    await user.type(option, 'Plano grátis{Enter}')
    await waitFor(() => expect(options()).toEqual(['Plano grátis']))
    await user.type(option, 'plano  GRÁTIS{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('! Essa opção já está na lista')
    await user.clear(option)
    await user.type(option, 'Servidor próprio{Enter}')
    await waitFor(() => expect(options()).toEqual(['Plano grátis', 'Servidor próprio']))

    // Escolher ainda não decide.
    await user.click(screen.getByRole('button', { name: 'Plano grátis' }))
    expect(decisions()[0]?.decided_at ?? null).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Decidir' }))
    await waitFor(() => expect(decisions()[0]).toMatchObject({ choice: 'Plano grátis', reason: '' }))
    const log = within(area()).getByRole('region', { name: 'Decididas' })
    expect(within(log).getByText('Em vez de: Servidor próprio')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(decisions()[0]).toMatchObject({ choice: null, decided_at: null }))
    expect(options()).toEqual(['Plano grátis', 'Servidor próprio'])
  })

  it('"Rever" reabre com a escolha e o porquê de antes à mão', async () => {
    const user = userEvent.setup()
    const d = addDecision({
      question: 'Que cores usar?',
      options: ['Frias', 'Quentes'],
      choice: 'Frias',
      reason: 'É a cor do ateliê.',
      due_on: '2026-12-10',
      decided_at: noon('18'),
    })
    await open('?ver=decisoes')
    await user.click(await screen.findByRole('button', { name: 'Rever: Que cores usar?' }))
    expect(await screen.findByRole('button', { name: 'Frias', pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Por quê? Opcional' })).toHaveValue('É a cor do ateliê.')
    await user.click(screen.getByRole('button', { name: 'Quentes' }))
    await user.click(screen.getByRole('button', { name: 'Decidir' }))
    await waitFor(() => expect(saved('project_decisions', d.id)).toMatchObject({ choice: 'Quentes' }))
  })

  it('a do prazo mais perto abre primeiro; as outras esperam em linha, e o prazo se edita', async () => {
    const user = userEvent.setup()
    const later = addDecision({ question: 'Vai ter blog?' })
    addDecision({ question: 'Quem traduz?', due_on: '2026-12-22', options: ['A cliente'] })
    await open('?ver=decisoes')
    expect(await within(area()).findByRole('heading', { name: 'Quem traduz?' })).toBeInTheDocument()
    expect(screen.getByText('! Era para ontem')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Vai ter blog\? Sem opções ainda/ }))
    expect(within(area()).getByRole('heading', { name: 'Vai ter blog?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pôr prazo' }))
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Decidir até'), {
      target: { value: '2026-12-24' },
    })
    await waitFor(() => expect(saved('project_decisions', later.id)?.due_on).toBe('2026-12-24'))
    await user.keyboard('{Escape}')
    expect(await screen.findByText('Decidir até amanhã')).toBeInTheDocument()
  })

  it('se não carregar, diz e tenta de novo, sem derrubar o resto do projeto', async () => {
    addDecision({ question: 'Vai ter blog?' })
    h.db.failNext.project_decisions = 'permission denied'
    await open('?ver=decisoes')
    expect(await screen.findByText('Não deu para carregar as decisões')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('heading', { name: 'Vai ter blog?' })).toBeInTheDocument()
  })
})
