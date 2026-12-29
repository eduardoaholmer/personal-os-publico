import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addEvent, seedCalendar } from '@/test/calendar-fixtures'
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
type LessonRow = { id: string; module: string; title: string; done_at: string | null; prior?: boolean }

const STAMP = '2026-12-01T00:00:00Z'
const base = { user_id: 'u1', deleted_at: null, created_at: STAMP, updated_at: STAMP }

const push = (table: string, row: Row) => (h.db.tables[table] ??= []).push({ ...base, ...row })
const lesson = (id: string, module: string, title: string, done_at: string | null = null): LessonRow => ({
  id,
  module,
  title,
  done_at,
})

/** 5 aulas em 2 módulos; as duas primeiras feitas ontem e anteontem. */
function addCourse(patch: Row = {}) {
  push('study_courses', {
    id: 'c1',
    workspace_id: 'w1',
    name: 'Lógica',
    kind: 'online',
    art: 'blocos',
    position: 1,
    archived_at: null,
    lessons: [
      lesson('l1', 'Repetição', 'O laço while', '2026-12-21T23:00:00Z'),
      lesson('l2', 'Repetição', 'O laço for', '2026-12-22T23:00:00Z'),
      lesson('l3', 'Repetição', 'Parar e pular'),
      lesson('l4', 'Listas', 'O que é uma lista'),
      lesson('l5', 'Listas', 'Fatiar'),
    ],
    ...patch,
  })
}
const addSession = (id: string, started: string, finished: string | null, patch: Row = {}) =>
  push('study_sessions', {
    id,
    course_id: 'c1',
    lesson_id: null,
    started_at: started,
    paused_at: null,
    paused_ms: 0,
    finished_at: finished,
    completed: false,
    ...patch,
  })
/** 40 e 50 minutos nos dois dias anteriores. */
function addTimes() {
  addSession('s1', '2026-12-21T22:20:00Z', '2026-12-21T23:00:00Z', { lesson_id: 'l1', completed: true })
  addSession('s2', '2026-12-22T22:10:00Z', '2026-12-22T23:00:00Z', { lesson_id: 'l2', completed: true })
}

const course = (id = 'c1') => h.db.tables.study_courses?.find((c) => c.id === id)
const lessonsIn = (row: Row | undefined) => (row?.lessons ?? []) as LessonRow[]
const sessions = () => (h.db.tables.study_sessions ?? []).filter((s) => !s.deleted_at)
const notes = () => h.db.tables.notes ?? []

function open(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}
const region = (name: string | RegExp) => screen.findByRole('region', { name }, { timeout: 4000 })

beforeEach(() => {
  // Quarta, 23 dez 2026, 19h30 em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T22:30:00Z'))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  h.db.tables.notes = []
  h.db.rpc.merge_profile_preferences = ({ patch }) => {
    const profile = h.db.tables.profiles?.[0] as { preferences: Row }
    profile.preferences = { ...profile.preferences, ...(patch as Row) }
    return profile
  }
})
afterEach(() => vi.useRealTimers())

describe('cursos', () => {
  it('sem curso, a tela explica e a lista colada vira módulos e aulas', async () => {
    const user = userEvent.setup()
    open('/estudos')
    expect(await screen.findByText('Nenhum curso ainda', {}, { timeout: 4000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Criar curso' }))

    const form = await screen.findByRole('dialog', { name: 'Novo curso' })
    await user.click(within(form).getByRole('button', { name: 'Criar curso' }))
    expect(within(form).getByLabelText('Nome')).toHaveAccessibleDescription(/Dê um nome ao curso/)
    await user.type(within(form).getByLabelText('Nome'), 'Desenvolvimento web')
    await user.click(within(form).getByLabelText('Aulas, uma por linha'))
    await user.paste('# HTML\n1. Estrutura (08:00)\n2. Tabelas (09:15)\n# CSS\n3. Cores\n4. Flexbox')
    expect(form).toHaveTextContent('2 módulos, 4 aulas')
    await user.selectOptions(within(form).getByLabelText('Você está em qual aula?'), 'Cores')
    await user.click(within(form).getByRole('button', { name: 'Criar curso' }))

    const hero = await region('O que estudar')
    expect(hero).toHaveTextContent('Cores')
    expect(hero).toHaveTextContent('módulo 2, CSS')
    await waitFor(() => expect(h.db.tables.study_courses).toHaveLength(1))
    const saved = h.db.tables.study_courses?.[0]
    expect(saved).toMatchObject({ name: 'Desenvolvimento web', kind: 'online', workspace_id: 'w1' })
    expect(lessonsIn(saved).map((l) => [l.module, l.title, l.done_at !== null, l.prior ?? false])).toEqual([
      ['HTML', 'Estrutura', true, true],
      ['HTML', 'Tabelas', true, true],
      ['CSS', 'Cores', false, false],
      ['CSS', 'Flexbox', false, false],
    ])
  })

  it('editar a lista guarda o que já foi feito e avisa do que sai', async () => {
    const user = userEvent.setup()
    addCourse()
    open('/estudos?editar=c1')
    const form = await screen.findByRole('dialog', { name: 'Editar curso' }, { timeout: 4000 })
    const list = within(form).getByLabelText('Aulas, uma por linha')
    await user.clear(list)
    await user.click(list)
    await user.paste('# Repetição\nO laço for\nParar e pular\nExercícios')
    expect(form).toHaveTextContent('Uma aula feita sai da lista')
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(lessonsIn(course()).map((l) => [l.id, l.done_at !== null])).toEqual([
        ['l2', true],
        ['l3', false],
        [expect.any(String), false],
      ]),
    )
  })

  it('marcar uma aula no curso conta na hora; arquivar tira da tela e dá para voltar', async () => {
    const user = userEvent.setup()
    addCourse()
    open('/estudos?curso=c1')
    const sheet = await screen.findByRole('dialog', { name: 'Lógica' }, { timeout: 4000 })
    await user.click(within(sheet).getByRole('checkbox', { name: 'Parar e pular' }))
    expect(sheet).toHaveTextContent('3 de 5 aulas')
    await waitFor(() => expect(lessonsIn(course())[2]?.done_at).toBeTruthy())

    await user.click(within(sheet).getByRole('button', { name: 'Arquivar' }))
    expect(await screen.findByText('Nenhum curso ainda')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver arquivados' }))
    const archived = await screen.findByRole('dialog', { name: 'Cursos arquivados' })
    await user.click(within(archived).getByRole('button', { name: 'Tirar do arquivo: Lógica' }))
    await waitFor(() => expect(course()?.archived_at).toBeNull())
  })

  it('a prova vira tarefa com prazo, ligada ao curso', async () => {
    const user = userEvent.setup()
    addCourse({ workspace_id: 'w2' })
    open('/estudos?prova=c1')
    const form = await screen.findByRole('dialog', { name: 'Prova ou entrega' }, { timeout: 4000 })
    await user.type(within(form).getByLabelText('O que é'), 'Prova 1')
    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(h.db.tables.tasks).toEqual([
        expect.objectContaining({
          title: 'Prova 1',
          course_id: 'c1',
          workspace_id: 'w2',
          has_time: false,
          due_at: '2026-12-30T00:00:00.000Z',
        }),
      ]),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Lógica' })
    expect(within(sheet).getByRole('region', { name: 'Provas e entregas' })).toHaveTextContent('30 dez')
    // As aulas não entram na lista de tarefas.
    expect(h.db.tables.tasks).toHaveLength(1)
  })

  it('o bloco é um evento do calendário com o curso', async () => {
    const user = userEvent.setup()
    addCourse({ workspace_id: 'w2' })
    open('/estudos?bloco=c1')
    const form = await screen.findByRole('dialog', { name: 'Novo evento' }, { timeout: 4000 })
    expect(within(form).getByLabelText('Nome do evento')).toHaveValue('Estudar Lógica')
    expect(within(form).getByLabelText('Curso')).toHaveValue('c1')
    await user.click(within(form).getByRole('button', { name: 'Criar evento' }))
    await waitFor(() =>
      expect(h.db.tables.events).toEqual([
        expect.objectContaining({
          title: 'Estudar Lógica',
          course_id: 'c1',
          workspace_id: 'w2',
          starts_at: '2026-12-23T23:00:00.000Z',
          ends_at: '2026-12-24T00:00:00.000Z',
        }),
      ]),
    )
    const blocks = await screen.findByRole('list', { name: 'Próximos blocos de estudo' })
    expect(blocks).toHaveTextContent('Hoje, 20:00')
  })
})

describe('a semana', () => {
  it('soma o que foi estudado com o que está marcado e guarda a meta', async () => {
    const user = userEvent.setup()
    addCourse()
    addTimes()
    addEvent(h.db, {
      title: 'Estudar',
      course_id: 'c1',
      starts_at: '2026-12-25T12:00:00Z',
      ends_at: '2026-12-25T14:00:00Z',
    })
    open('/estudos')
    const week = await region('Esta semana')
    expect(week).toHaveTextContent('3h30')
    await user.click(within(week).getByRole('button', { name: /meta/i }))
    const sheet = await screen.findByRole('dialog', { name: 'Meta da semana' })
    await user.click(within(sheet).getByRole('button', { name: 'Meia hora a menos' }))
    await user.click(within(sheet).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(h.db.tables.profiles?.[0]).toMatchObject({ preferences: { study_goal: 270 } }))
    // 1h30 feitas e 2h marcadas, de 4h30.
    await waitFor(() => expect(week).toHaveTextContent('Falta 1h para a meta'))
  })

  it('com um espaço escolhido, só aparece o que é dele', async () => {
    addCourse()
    addCourse({ id: 'c2', name: 'Inglês', workspace_id: 'w2', position: 2 })
    addTimes()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    open('/estudos')
    const courses = await region('Cursos')
    expect(within(courses).getByText('Inglês')).toBeInTheDocument()
    expect(within(courses).queryByText('Lógica')).not.toBeInTheDocument()
  })
})

describe('estudando', () => {
  it('estudar, pausar, concluir, desfazer: a aula e o tempo andam juntos', async () => {
    const user = userEvent.setup()
    addCourse()
    addTimes()
    open('/estudos')
    await user.click(within(await region('O que estudar')).getByRole('button', { name: 'Estudar agora' }))

    const clock = await region('Cronômetro')
    expect(clock).toHaveTextContent('Parar e pular')
    await waitFor(() => expect(sessions()).toHaveLength(3))
    const running = () => sessions()[2]
    expect(running()).toMatchObject({ course_id: 'c1', lesson_id: 'l3', finished_at: null })

    vi.setSystemTime(new Date('2026-12-23T22:50:00Z'))
    await user.click(within(clock).getByRole('button', { name: 'Pausar' }))
    expect(await within(clock).findByText('em pausa')).toBeInTheDocument()
    vi.setSystemTime(new Date('2026-12-23T23:00:00Z'))
    await user.click(within(clock).getByRole('button', { name: 'Continuar' }))
    vi.setSystemTime(new Date('2026-12-23T23:05:00Z'))

    within(clock).getByRole('button', { name: 'Deslize para concluir' }).focus()
    await user.keyboard('{Enter}')
    const result = await region('Resultado')
    expect(result).toHaveTextContent('Módulo inteiro feito.')
    expect(result).toHaveTextContent('+25 min')
    expect(result).toHaveTextContent('1h55')
    expect(result).toHaveTextContent('3 dias')
    expect(result).toHaveTextContent('A seguir: O que é uma lista')
    await waitFor(() => expect(lessonsIn(course())[2]?.done_at).toBeTruthy())
    expect(running()).toMatchObject({ completed: true, paused_ms: 600_000 })

    await user.click(within(result).getByRole('button', { name: 'Desfazer' }))
    expect(await region('Cronômetro')).toHaveTextContent('Parar e pular')
    await waitFor(() => expect(lessonsIn(course())[2]?.done_at).toBeNull())
    expect(running()).toMatchObject({ completed: false, finished_at: null })
  })

  it('parar por hoje guarda só o tempo, e a dúvida escrita vira anotação', async () => {
    const user = userEvent.setup()
    addCourse()
    addSession('s9', '2026-12-23T22:00:00Z', null, { lesson_id: 'l3' })
    open('/estudos/andamento')
    const clock = await region('Cronômetro')
    await user.type(screen.getByLabelText('Dúvida'), 'Quando usar break?')
    await user.click(within(clock).getByRole('button', { name: 'Parar por hoje' }))

    const hero = await region('O que estudar')
    expect(hero).toHaveTextContent('Parar e pular')
    await waitFor(() => expect(sessions()[0]?.finished_at).toBeTruthy())
    expect(lessonsIn(course())[2]?.done_at).toBeNull()
    await waitFor(() =>
      expect(notes()).toEqual([
        expect.objectContaining({
          title: 'Dúvida: Parar e pular',
          tags: ['dúvida'],
          workspace_id: 'w1',
          content: 'Quando usar break?\n\n[Lógica](curso:c1)',
        }),
      ]),
    )
  })

  it('cronômetro esquecido pergunta quanto foi e não soma a noite inteira', async () => {
    const user = userEvent.setup()
    addCourse()
    addTimes()
    addSession('s9', '2026-12-23T08:00:00Z', null, { lesson_id: 'l3' })
    open('/estudos/andamento')
    const clock = await region('Cronômetro')
    expect(clock).toHaveTextContent('O cronômetro está ligado há 14h30')
    const field = within(clock).getByLabelText('Minutos de estudo')
    expect(field).toHaveValue('45')
    await user.clear(field)
    await user.click(within(clock).getByRole('button', { name: 'Usar este tempo' }))
    expect(field).toHaveAccessibleDescription(/De 1 a 870 minutos/)
    await user.type(field, '30')
    await user.click(within(clock).getByRole('button', { name: 'Usar este tempo' }))
    expect(await within(clock).findByText('em pausa')).toBeInTheDocument()
    await waitFor(() => expect(sessions()[2]).toMatchObject({ paused_ms: 840 * 60_000 }))
  })

  it('sem estudo aberto, a tela do cronômetro leva de volta', async () => {
    addCourse()
    open('/estudos/andamento')
    expect(await screen.findByText('Nenhum estudo em andamento', {}, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('no resto do app', () => {
  it('o dashboard mostra a próxima aula, e só quando há curso', async () => {
    const user = userEvent.setup()
    addCourse()
    addTimes()
    open('/')
    const widget = await screen.findByRole('region', { name: 'Estudos' }, { timeout: 4000 })
    expect(widget).toHaveTextContent('Parar e pular')
    expect(widget).toHaveTextContent('1h30 na semana')
    await user.click(within(widget).getByRole('button', { name: 'Estudar agora' }))
    expect(await region('Cronômetro')).toBeInTheDocument()
  })

  it('a busca acha o curso pelo nome de uma aula', async () => {
    const user = userEvent.setup()
    addCourse()
    open('/tarefas')
    await screen.findByRole('heading', { name: 'Tarefas', level: 1 }, { timeout: 4000 })
    await user.keyboard('{Control>}k{/Control}')
    await user.type(await screen.findByRole('combobox', { name: /Buscar ou executar/ }), 'laco while')
    await user.click(await screen.findByRole('option', { name: /Lógica/ }))
    expect(await screen.findByRole('dialog', { name: 'Lógica' }, { timeout: 4000 })).toBeInTheDocument()
  })

  it('a revisão da semana conta as horas de estudo', async () => {
    addCourse()
    addTimes()
    open('/revisao?semana=esta')
    const numbers = await region('A semana em números')
    await waitFor(() => expect(numbers).toHaveTextContent('1h30 de estudo'))
  })

  it('sem conexão com o banco, o erro é claro e dá para tentar de novo', async () => {
    const user = userEvent.setup()
    addCourse()
    h.db.failNext.study_courses = 'caiu'
    open('/estudos')
    const title = await screen.findByText('Não deu para carregar os estudos', {}, { timeout: 8000 })
    expect(title).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await region('O que estudar')).toHaveTextContent('Parar e pular')
  }, 12_000)
})
