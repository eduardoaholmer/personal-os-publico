import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, addMilestone, addTask, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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

/** Sexta, 25 dez 2026, 09:00 em São Paulo: fecha a semana de 21 a 27. */
const FRIDAY = new Date('2026-12-25T12:00:00Z')

function open(path = '/revisao') {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}

const zone = (name: string) => screen.findByRole('region', { name }, { timeout: 4000 })
const decide = () => zone('Para decidir')
const title = async () => within(await decide()).getByRole('heading', { level: 3 }).textContent
const rowOf = (table: string, id: unknown) => h.db.tables[table]?.find((row) => row.id === id)
const dueOf = (id: unknown) => rowOf('tasks', id)?.due_at
const press = async (name: string | RegExp) =>
  userEvent.click(await within(await decide()).findByRole('button', { name }))

beforeEach(() => {
  // O jsdom não rola a página.
  Element.prototype.scrollIntoView = vi.fn()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FRIDAY)
  h.db = createFakeDb()
  seedCalendar(h.db)
  for (const table of ['notes', 'note_folders', 'entity_links', 'workouts', 'workout_sessions', 'habits'])
    h.db.tables[table] = []
  for (const table of ['habit_logs', 'goals', 'study_courses', 'study_sessions', 'project_decisions'])
    h.db.tables[table] = []
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useWorkspaceFilterStore.setState({ filter: 'all' })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('as duas semanas', () => {
  it('cada dia mostra o que foi feito, o que venceu e o que vem, com os dados dos módulos', async () => {
    addTask(h.db, { title: 'Enviar proposta', status: 'done', completed_at: '2026-12-22T15:00:00Z' })
    addTask(h.db, { title: 'Da semana passada', status: 'done', completed_at: '2026-12-18T15:00:00Z' })
    addTask(h.db, { title: 'Pagar conta', due_at: '2026-12-22T00:00:00Z' })
    addTask(h.db, { title: 'Preparar aula', due_at: '2026-12-29T00:00:00Z' })
    addMilestone(h.db, { name: 'Protótipo', completed_at: '2026-12-23T15:00:00Z' })
    addEvent(h.db, { title: 'Dentista', starts_at: '2026-12-22T13:00:00Z', ends_at: '2026-12-22T14:00:00Z' })
    addEvent(h.db, { title: 'Reunião', starts_at: '2026-12-29T13:00:00Z', ends_at: '2026-12-29T14:00:00Z' })
    const user = userEvent.setup()
    open()

    const past = await zone('A semana que passou')
    expect(within(past).getByRole('heading', { name: '21 a 27 dez' })).toBeInTheDocument()
    const tuesday = within(past).getByRole('button', {
      name: 'ter 22: 1 tarefa feita, 1 compromisso e 1 atrasada',
    })
    expect(within(past).getByRole('button', { name: 'qua 23: 1 marco concluído' })).toBeInTheDocument()
    await user.click(tuesday)
    const card = await screen.findByRole('dialog', { name: 'Terça, 22 dez' })
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Enviar propostaPessoal', '!Pagar contaVenceu neste dia', 'DentistaPessoal'])
    await user.keyboard('{Escape}')

    const next = await zone('A semana que vem')
    expect(within(next).getByRole('heading', { name: '28 dez a 3 jan' })).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: /ter 29: Reunião e Preparar aula/ })).toBeInTheDocument()

    // Voltar uma semana muda só a que passou.
    await user.click(within(past).getByRole('button', { name: 'Semana anterior' }))
    expect(within(past).getByRole('button', { name: 'sex 18: 1 tarefa feita' })).toBeInTheDocument()
    expect(within(next).getByRole('heading', { name: '28 dez a 3 jan' })).toBeInTheDocument()
  })

  it('no computador o que passou vem antes; no celular, o que falta decidir', async () => {
    addTask(h.db, { title: 'Pagar conta', due_at: '2026-12-22T00:00:00Z' })
    const names = ['A semana que passou', 'Para decidir', 'A semana que vem']
    const order = () =>
      screen
        .getAllByRole('region')
        .map((region) => region.getAttribute('aria-label') ?? '')
        .filter((name) => names.includes(name))
    const { unmount } = open()
    await decide()
    expect(order()).toEqual(['Para decidir', 'A semana que vem', 'A semana que passou'])
    unmount()
    const restore = wideScreen()
    try {
      open()
      await decide()
      expect(order()).toEqual(names)
    } finally {
      restore()
    }
  })

  it('respeita o espaço escolhido', async () => {
    const day = { status: 'done', completed_at: '2026-12-22T15:00:00Z' }
    addTask(h.db, { title: 'Da casa', ...day })
    addTask(h.db, { title: 'Do trabalho', workspace_id: 'w2', ...day })
    addTask(h.db, { title: 'Atrasada de casa', due_at: '2026-12-22T00:00:00Z' })
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    open()
    expect(within(await zone('A semana que passou')).getByText('1 feita')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
  })

  it('uma semana de meses atrás busca as tarefas que a lista já não guarda e avisa se não vierem', async () => {
    addTask(h.db, { title: 'Antiga', status: 'done', completed_at: '2026-11-18T15:00:00Z' })
    const user = userEvent.setup()
    open()
    const past = await zone('A semana que passou')
    expect(within(past).getByRole('heading', { name: '21 a 27 dez' })).toBeInTheDocument()
    h.db.failNext.tasks = 'caiu'
    for (let i = 0; i < 5; i += 1)
      await user.click(within(past).getByRole('button', { name: 'Semana anterior' }))
    expect(within(past).getByRole('heading', { name: '16 a 22 nov' })).toBeInTheDocument()
    expect(
      await within(past).findByRole('button', { name: 'qua 18: 1 tarefa feita' }, { timeout: 6000 }),
    ).toBeInTheDocument()
  }, 12_000)
})

describe('uma coisa por vez', () => {
  it('passa para o dia sugerido, com o mesmo horário, e desfaz', async () => {
    const timed = addTask(h.db, { title: 'Ligar', due_at: '2026-12-22T17:30:00.000Z', has_time: true })
    addTask(h.db, { title: 'Pagar conta', due_at: '2026-12-23T00:00:00Z' })
    addTask(h.db, { title: 'Já marcada', due_at: '2026-12-28T00:00:00Z' })
    open()
    expect(await title()).toBe('Ligar')
    expect(
      within(await decide()).getByRole('heading', { name: /2 atrasadas para decidir/ }),
    ).toBeInTheDocument()

    await press(/^Passar para terça livre$/)
    await waitFor(() => expect(dueOf(timed.id)).toBe('2026-12-29T17:30:00.000Z'))
    expect(await title()).toBe('Pagar conta')
    expect(await screen.findByText('Passou para terça, 29.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(dueOf(timed.id)).toBe('2026-12-22T17:30:00.000Z'))
    expect(await title()).toBe('Ligar')
  })

  it('no celular, qualquer dos sete dias; nas teclas, de 1 a 7', async () => {
    const first = addTask(h.db, { title: 'Ligar', due_at: '2026-12-22T00:00:00Z' })
    const milestone = addMilestone(h.db, { name: 'Lançamento', due_on: '2026-12-23' })
    open()
    await press('Passar para dom 3: livre')
    await waitFor(() => expect(dueOf(first.id)).toBe('2027-01-03T00:00:00.000Z'))
    expect(await title()).toBe('Lançamento')
    await userEvent.keyboard('5')
    await waitFor(() => expect(rowOf('milestones', milestone.id)?.due_on).toBe('2027-01-01'))
    expect(await screen.findByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
  })

  it('já fiz, sem data e excluir agem na própria tarefa; pular só muda a ordem', async () => {
    const rows = ['Um', 'Dois', 'Três'].map((name, i) =>
      addTask(h.db, { title: name, due_at: `2026-12-2${i + 1}T00:00:00Z` }),
    )
    open()
    await press('Pular')
    expect(await title()).toBe('Dois')
    await press('Já fiz')
    await waitFor(() => expect(rowOf('tasks', rows[1]?.id)?.status).toBe('done'))
    expect(await title()).toBe('Três')
    await press('Sem data')
    await waitFor(() => expect(dueOf(rows[2]?.id)).toBeNull())
    expect(await title()).toBe('Um')
    expect(within(await decide()).queryByRole('button', { name: 'Pular' })).not.toBeInTheDocument()
    await press('Excluir')
    await waitFor(() => expect(rowOf('tasks', rows[0]?.id)?.deleted_at).toBeTruthy())
    expect(await screen.findByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
  })

  it('ver todas manda várias para o mesmo dia, com um desfazer só', async () => {
    const task = addTask(h.db, { title: 'Pagar conta', due_at: '2026-12-22T00:00:00Z' })
    const milestone = addMilestone(h.db, { name: 'Lançamento', due_on: '2026-12-23' })
    const user = userEvent.setup()
    open()
    await press('Ver todas')
    const panel = await screen.findByRole('dialog', { name: '2 atrasadas' })
    expect(panel).toHaveTextContent('Marco, venceu quarta, 23')
    await user.click(within(panel).getByRole('button', { name: 'qui 31' }))
    await user.click(within(panel).getByRole('button', { name: 'Passar as 2 para quinta' }))
    await waitFor(() => expect(dueOf(task.id)).toBe('2026-12-31T00:00:00.000Z'))
    expect(rowOf('milestones', milestone.id)?.due_on).toBe('2026-12-31')
    expect(await screen.findByText('2 passaram para quinta, 31.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(rowOf('milestones', milestone.id)?.due_on).toBe('2026-12-23'))
    expect(dueOf(task.id)).toBe('2026-12-22T00:00:00Z')
  })

  it('decidir uma da lista traz ela para a frente', async () => {
    addTask(h.db, { title: 'Um', due_at: '2026-12-21T00:00:00Z' })
    addTask(h.db, { title: 'Dois', due_at: '2026-12-22T00:00:00Z' })
    open()
    await press('Ver todas')
    await userEvent.click(await screen.findByRole('button', { name: 'Decidir Dois' }))
    expect(await title()).toBe('Dois')
  })

  it('sem data não conta como atrasada: só entra se a pessoa quiser, e dá para parar', async () => {
    const loose = addTask(h.db, { title: 'Ler contrato' })
    addTask(h.db, { title: 'Trocar a lâmpada', created_at: '2026-12-20T12:00:00Z' })
    open()
    expect(await screen.findByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
    expect(screen.getByText('Segunda está livre.')).toBeInTheDocument()
    await press('Encaixar as 2 sem data')
    expect(await title()).toBe('Ler contrato')
    expect(await decide()).toHaveTextContent('Sem data, criada há 25 dias')
    expect(within(await decide()).queryByRole('button', { name: 'Sem data' })).not.toBeInTheDocument()
    await press(/^Passar para segunda livre$/)
    await waitFor(() => expect(dueOf(loose.id)).toBe('2026-12-28T00:00:00.000Z'))
    expect(await title()).toBe('Trocar a lâmpada')
    await press('Parar')
    expect(await screen.findByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Encaixar/ })).not.toBeInTheDocument()
  })

  it('dois cliques seguidos são uma decisão', async () => {
    const [first, second] = ['Um', 'Dois'].map((name) =>
      addTask(h.db, { title: name, due_at: '2026-12-22T00:00:00Z' }),
    )
    open()
    await userEvent.dblClick(
      await within(await decide()).findByRole('button', { name: /^Passar para segunda livre/ }),
    )
    await waitFor(() => expect(dueOf(first?.id)).toBe('2026-12-28T00:00:00.000Z'))
    expect(dueOf(second?.id)).toBe('2026-12-22T00:00:00Z')
  })
})

describe('os números', () => {
  it('seis semanas por assunto, com hábitos e sem finanças', async () => {
    for (const day of ['2026-12-15', '2026-12-16', '2026-12-22'])
      addTask(h.db, { title: 'Feita', status: 'done', completed_at: `${day}T15:00:00Z` })
    const stamp = '2026-12-01T00:00:00Z'
    h.db.tables.habits = [
      {
        id: 'h1',
        user_id: 'u1',
        workspace_id: 'w1',
        name: 'Ler',
        frequency: 'daily',
        source: 'manual',
        pauses: [],
        starts_on: '2026-12-21',
        position: 1,
        archived_at: null,
        deleted_at: null,
        created_at: stamp,
        updated_at: stamp,
      },
    ]
    h.db.tables.habit_logs = ['2026-12-21', '2026-12-22'].map((day, i) => ({
      id: `l${i}`,
      user_id: 'u1',
      habit_id: 'h1',
      day,
      deleted_at: null,
      created_at: stamp,
      updated_at: stamp,
    }))
    open()
    const numbers = await zone('A semana em números')
    const cards = await within(numbers).findAllByRole('listitem', {}, { timeout: 4000 })
    expect(cards.map((card) => card.textContent)).toEqual([
      '1 tarefa2 na anterior',
      expect.stringMatching(/^2 de \d hábitos2 a mais/),
    ])
    expect(h.db.calls.some(({ table }) => table.startsWith('finance'))).toBe(false)
  })
})

describe('a linha da semana', () => {
  const field = () => screen.findByRole('textbox', { name: 'Uma linha sobre a semana' }, { timeout: 4000 })
  const note = (patch: Record<string, unknown>) =>
    (h.db.tables.notes ??= []).push({
      id: `n${h.db.tables.notes?.length ?? 0}`,
      user_id: 'u1',
      workspace_id: 'w1',
      project_id: null,
      folder_id: null,
      title: 'Nota',
      content: '',
      tags: [],
      is_favorite: false,
      archived_at: null,
      deleted_at: null,
      created_at: '2026-12-20T12:00:00Z',
      updated_at: '2026-12-20T12:00:00Z',
      ...patch,
    })

  it('nasce uma nota por semana em Anotações, e a segunda escrita muda a mesma', async () => {
    addTask(h.db, { title: 'Feita', status: 'done', completed_at: '2026-12-22T15:00:00Z' })
    const user = userEvent.setup()
    open()
    await user.type(await field(), 'Fechei as cores{Enter}')
    await waitFor(() => expect(h.db.tables.notes).toHaveLength(1))
    expect(h.db.tables.notes?.[0]).toMatchObject({
      title: 'Revisão da semana: 21 a 27 dez 2026',
      content: 'Fechei as cores',
      workspace_id: 'w1',
    })
    expect(await screen.findByRole('link', { name: 'Abrir a nota' })).toHaveAttribute(
      'href',
      `/anotacoes/${String(h.db.tables.notes?.[0]?.id)}`,
    )
    await user.type(await field(), ' e o site{Enter}')
    await waitFor(() => expect(h.db.tables.notes?.[0]?.content).toBe('Fechei as cores e o site'))
    expect(h.db.tables.notes).toHaveLength(1)
  })

  it('as anteriores levam para a semana delas; nota com formatação só se muda lá', async () => {
    note({ title: 'Revisão da semana: 14 a 20 dez 2026', content: 'Semana curta.' })
    note({ title: 'Revisão da semana: 21 a 27 dez 2026', content: 'Semana **boa** e curta' })
    const user = userEvent.setup()
    open()
    expect(await field()).toHaveAttribute('readonly')
    expect(screen.getByText('Tem formatação: mude na nota')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /14 a 20 dez/ }))
    expect(await screen.findByRole('textbox', { name: 'Uma linha sobre 14 a 20 dez' })).toHaveValue(
      'Semana curta.',
    )
    expect(screen.getByRole('heading', { name: 'Outras semanas' })).toBeInTheDocument()
  })
})

describe('decisões dos projetos', () => {
  const addDecision = (id: string, patch: Record<string, unknown>) =>
    h.db.tables.project_decisions?.push({
      id,
      user_id: 'u1',
      project_id: 'p1',
      milestone_id: null,
      question: id,
      options: [],
      choice: null,
      reason: '',
      due_on: null,
      decided_at: null,
      deleted_at: null,
      created_at: '2026-12-20T12:00:00Z',
      updated_at: '2026-12-20T12:00:00Z',
      ...patch,
    })

  it('a que está em aberto se decide aqui, tem volta e não vira tarefa', async () => {
    const user = userEvent.setup()
    addMilestone(h.db, { name: 'No ar', due_on: '2027-01-20' })
    addDecision('Vai ter blog?', {})
    addDecision('Onde hospedar?', { due_on: '2026-12-24', options: ['Plano grátis', 'Servidor próprio'] })
    addDecision('Já foi', { options: ['Sim'], choice: 'Sim', decided_at: '2026-12-21T12:00:00Z' })
    open()
    const block = await zone('Decisões em aberto')
    // A do prazo mais perto primeiro.
    expect(
      within(block)
        .getAllByRole('heading', { level: 3 })
        .map((q) => q.textContent),
    ).toEqual(['Onde hospedar?', 'Vai ter blog?'])
    expect(within(block).getByText('! Era para ontem')).toBeInTheDocument()
    expect(within(block).getByRole('link', { name: 'Escrever as opções: Vai ter blog?' })).toHaveAttribute(
      'href',
      '/projetos/p1?ver=decisoes',
    )
    await user.click(within(block).getByRole('button', { name: 'Plano grátis' }))
    await waitFor(() =>
      expect(rowOf('project_decisions', 'Onde hospedar?')).toMatchObject({ choice: 'Plano grátis' }),
    )
    expect(within(block).queryByText('Onde hospedar?')).not.toBeInTheDocument()
    expect(h.db.tables.tasks).toHaveLength(0)
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(await within(block).findByText('Onde hospedar?')).toBeInTheDocument()
  })

  it('projeto arquivado, concluído ou de outro espaço não pede decisão', async () => {
    addMilestone(h.db, { name: 'No ar' })
    Object.assign(h.db.tables.projects?.[0] ?? {}, { status: 'done' })
    addDecision('Onde hospedar?', {})
    open()
    await zone('Uma linha sobre a semana')
    expect(screen.queryByRole('region', { name: 'Decisões em aberto' })).not.toBeInTheDocument()
  })
})

describe('os outros estados', () => {
  it('na primeira semana, explica o que vai aparecer e oferece criar uma tarefa', async () => {
    open()
    expect(
      await screen.findByRole('heading', { name: 'Sua primeira semana está em branco' }, { timeout: 4000 }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'A semana em números' })).not.toBeInTheDocument()
    await press('Criar uma tarefa')
    expect(await screen.findByRole('dialog', { name: /Captura/ })).toBeInTheDocument()
  })

  it('não diz que está em branco se um dos módulos não carregou', async () => {
    h.db.failNext = Object.defineProperty({}, 'workout_sessions', { get: () => 'caiu', set: () => {} })
    open()
    expect(await screen.findByText('Os números não carregaram', {}, { timeout: 9000 })).toBeInTheDocument()
    expect(screen.queryByText('Sua primeira semana está em branco')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Semana decidida' })).toBeInTheDocument()
  }, 15_000)

  it('se não carregar, diz que os dados estão salvos e tenta de novo', async () => {
    addTask(h.db, { title: 'Pagar conta', due_at: '2026-12-22T00:00:00Z' })
    const failing = Object.defineProperty({ ...h.db.failNext }, 'tasks', {
      configurable: true,
      get: () => 'caiu',
      set: () => {},
    })
    h.db.failNext = failing
    open()
    expect(
      await screen.findByText('Não deu para montar a revisão', {}, { timeout: 9000 }),
    ).toBeInTheDocument()
    h.db.failNext = {}
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await title()).toBe('Pagar conta')
  }, 15_000)
})
