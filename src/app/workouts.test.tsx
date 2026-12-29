import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { seedCalendar, wideScreen } from '@/test/calendar-fixtures'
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
const press = (id: string, sets: number) => ({
  id,
  name: id,
  muscle: 'Peito',
  sets,
  reps: 10,
  kg: 20,
  rest: 90,
})

function addWorkout(id: string, name: string, exercises: unknown[], position = 1) {
  ;(h.db.tables.workouts ??= []).push({
    id,
    user_id: 'u1',
    workspace_id: 'w1',
    name,
    focus: '',
    exercises,
    position,
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
  })
}

function open(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}

beforeEach(() => {
  h.db = createFakeDb()
  seedCalendar(h.db)
  h.db.tables.notes = []
  h.db.tables.note_folders = []
  h.db.tables.workouts = []
  h.db.tables.workout_sessions = []
  useToastStore.setState({ toasts: [] })
})

/** Um treino encerrado `ago` dias atrás, com todas as séries iguais. */
function addSession(
  id: string,
  ago: number,
  exercises: ReturnType<typeof press>[],
  reps?: number[],
  notes = '',
) {
  const start = Date.now() - ago * 86_400_000
  ;(h.db.tables.workout_sessions ??= []).push({
    id,
    user_id: 'u1',
    workspace_id: 'w1',
    workout_id: 'f1',
    name: 'Treino A',
    plan: exercises,
    entries: exercises.flatMap((e) =>
      Array.from({ length: e.sets }, (_, i) => ({
        exercise: e.id,
        name: e.name,
        n: i + 1,
        reps: reps?.[i] ?? e.reps,
        kg: e.kg,
        at: new Date(start + i * 60_000).toISOString(),
      })),
    ),
    notes,
    started_at: new Date(start).toISOString(),
    finished_at: new Date(start + 52 * 60_000).toISOString(),
    deleted_at: null,
    created_at: STAMP,
    updated_at: STAMP,
  })
}

/** O botão principal ignora um toque dado logo depois de mudar de sentido. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 400)))
const slide = async (name: string) => {
  ;(await screen.findByRole('button', { name })).focus()
  await userEvent.keyboard('{Enter}')
}

it('sem fichas, a primeira nasce de uma linha por exercício', async () => {
  const user = userEvent.setup()
  open('/treinos')
  expect(await screen.findByRole('heading', { name: 'Carregue a barra' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nome da ficha')).toHaveValue('Treino A')

  await user.click(screen.getByRole('button', { name: 'Criar ficha' }))
  expect(screen.getByText(/Escreva pelo menos um exercício/)).toBeInTheDocument()

  await user.type(screen.getByLabelText('Exercícios, um por linha'), 'agachamento 4x8 42,5kg 60s')
  await user.click(screen.getByRole('button', { name: 'Flexão de braço 3x15' }))
  expect(screen.getByText('2 exercícios, 7 séries')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Criar ficha' }))

  const list = await screen.findByRole('list', { name: 'Exercícios de Treino A' })
  expect(within(list).getByRole('button', { name: 'Agachamento 4 × 8 · 42,5 kg' })).toBeInTheDocument()
  await waitFor(() => expect(h.db.tables.workouts).toHaveLength(1))
  expect(h.db.tables.workouts?.[0]).toMatchObject({
    name: 'Treino A',
    workspace_id: 'w1',
    exercises: [
      { name: 'Agachamento', sets: 4, reps: 8, kg: 42.5, rest: 60 },
      { name: 'Flexão de braço', sets: 3, reps: 15, kg: 0, rest: 90 },
    ],
  })
})

it('o que foi escrito em linhas continua nos campos', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2)])
  open('/treinos?ficha=nova')
  const sheet = await screen.findByRole('dialog', { name: 'Nova ficha' })
  expect(within(sheet).getByLabelText('Nome da ficha')).toHaveValue('Treino B')
  await user.type(within(sheet).getByLabelText('Exercícios, um por linha'), 'Remada baixa 3x10 48kg')
  await user.click(within(sheet).getByRole('button', { name: 'Preencher por campos' }))

  const form = await screen.findByRole('dialog', { name: 'Nova ficha' })
  await user.type(within(form).getByLabelText('Foco (opcional)'), 'Costas')
  await user.click(within(form).getByRole('button', { name: /Remada baixa/ }))
  expect(within(form).getByLabelText('Carga (kg)')).toHaveValue('48')
  await user.click(within(form).getByRole('button', { name: 'Criar ficha' }))
  await waitFor(() => expect(h.db.tables.workouts).toHaveLength(2))
  expect(h.db.tables.workouts?.[1]).toMatchObject({ name: 'Treino B', focus: 'Costas', position: 2 })
})

it('editar a ficha abre os campos de sempre', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2)])
  open('/treinos')
  await user.click(await screen.findByRole('button', { name: 'Editar ficha' }))
  const form = screen.getByRole('dialog', { name: 'Editar ficha' })
  await user.clear(within(form).getByLabelText('Nome'))
  await user.click(within(form).getByRole('button', { name: 'Salvar' }))
  expect(within(form).getByText(/Dê um nome à ficha/)).toBeInTheDocument()
  await user.type(within(form).getByLabelText('Nome'), 'Peito')
  await user.click(within(form).getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(h.db.tables.workouts?.[0]?.name).toBe('Peito'))
})

it('mostra a próxima ficha do rodízio, com as outras a um toque', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2)], 1)
  addWorkout('f2', 'Treino B', [press('Remada', 3)], 2)
  addSession('s1', 1, [press('Supino', 2)])
  open('/treinos')
  const tabs = await screen.findByRole('group', { name: 'Fichas' })
  expect(within(tabs).getByRole('button', { name: 'Treino B próximo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('list', { name: 'Exercícios de Treino B' })).toBeInTheDocument()
  await user.click(within(tabs).getByRole('button', { name: 'Treino A' }))
  expect(screen.getByRole('list', { name: 'Exercícios de Treino A' })).toBeInTheDocument()
  expect(screen.getByText(/2 séries, cerca de/)).toBeInTheDocument()
})

it('sugere subir a carga depois de dois treinos completos, e só muda com um toque', async () => {
  const user = userEvent.setup()
  const [supino, remada] = [press('Supino', 2), press('Remada', 2)]
  addWorkout('f1', 'Treino A', [supino, remada])
  addSession('s1', 2, [supino, remada])
  addSession('s2', 5, [supino])
  addSession('s3', 5, [remada], [10, 8])
  open('/treinos')
  const raise = await screen.findByRole('button', { name: 'Subir Supino para 22 kg' })
  expect(screen.queryByRole('button', { name: /Subir Remada/ })).not.toBeInTheDocument()
  expect(h.db.tables.workouts?.[0]?.exercises).toMatchObject([{ kg: 20 }, { kg: 20 }])

  await user.click(raise)
  await waitFor(() => expect(h.db.tables.workouts?.[0]?.exercises).toMatchObject([{ kg: 22 }, { kg: 20 }]))
  expect(screen.getByText('Supino em 22 kg')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Subir Supino/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(() => expect(h.db.tables.workouts?.[0]?.exercises).toMatchObject([{ kg: 20 }, { kg: 20 }]))
})

it('no celular, tocar no exercício abre as cargas dele numa folha', async () => {
  const user = userEvent.setup()
  const supino = press('Supino', 2)
  addWorkout('f1', 'Treino A', [supino])
  addSession('s1', 9, [{ ...supino, kg: 18 }])
  addSession('s2', 2, [supino], [10, 7])
  open('/treinos')
  await user.click(await screen.findByRole('button', { name: /^Supino/ }))
  const sheet = screen.getByRole('dialog', { name: 'Cargas de Supino' })
  expect(within(sheet).getByRole('heading', { name: 'De 18 para 20 kg' })).toBeInTheDocument()
  expect(within(sheet).getByText('Faltaram 3 repetições na última vez')).toBeInTheDocument()
  const chart = within(sheet).getByRole('list', { name: 'Carga em cada treino' })
  expect(within(chart).getAllByRole('listitem')).toHaveLength(3)
  expect(within(chart).getByText('Hoje: 2 × 10 · 20 kg')).toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog', { name: 'Cargas de Supino' })).not.toBeInTheDocument()
})

it('no computador, as cargas do exercício escolhido ficam ao lado', async () => {
  const restore = wideScreen()
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2), press('Remada', 2)])
  addSession('s1', 2, [press('Supino', 2)])
  open('/treinos')
  expect(await screen.findByRole('region', { name: 'Cargas de Supino' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /^Remada/ }))
  const pane = screen.getByRole('region', { name: 'Cargas de Remada' })
  expect(within(pane).getByText('Primeira vez')).toBeInTheDocument()
  restore()
})

it('os treinos feitos abrem com as séries, o recorde e a observação', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2)])
  addSession('s1', 9, [{ ...press('Supino', 2), kg: 18 }])
  addSession('s2', 1, [press('Supino', 2)], undefined, 'Banco na altura 4')
  open('/treinos')
  const pane = await screen.findByRole('region', { name: 'Treinos feitos' })
  await user.click(within(pane).getByRole('button', { name: 'Treino A Ontem, 52 min, 1 recorde' }))
  expect(within(pane).getByText('↑ recorde')).toBeInTheDocument()
  expect(within(pane).getByText('Banco na altura 4')).toBeInTheDocument()
  await user.click(within(pane).getByRole('button', { name: 'Apagar treino' }))
  await waitFor(() => expect(h.db.tables.workout_sessions?.[1]?.deleted_at).toBeTruthy())
  await waitFor(() => expect(within(pane).getAllByRole('listitem')).toHaveLength(1))
})

it('do início ao fim: registra, descansa, corrige, troca de exercício e atualiza a carga da ficha', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2), press('Crucifixo', 1)])
  const { router } = open('/treinos')
  await slide('Deslize para começar')
  await waitFor(() => expect(router.state.location.pathname).toBe('/treinos/andamento'))
  expect(await screen.findByRole('heading', { name: 'Supino' })).toBeInTheDocument()
  expect(screen.getByText('Primeira vez neste exercício')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Mais 2 kg' }))
  await user.click(screen.getByRole('button', { name: 'Menos uma repetição' }))
  await user.click(screen.getByRole('button', { name: 'Concluir série 1' }))

  // O descanso toma o lugar dos botões, e um toque repetido não o pula.
  expect(await screen.findByRole('img', { name: /^Descanso: 1 minuto/ })).toBeInTheDocument()
  expect(screen.getByText('A seguir: série 2, 10 × 22 kg')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Mais 2 kg' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Começar série 2' }))
  expect(screen.getByRole('img', { name: /^Descanso/ })).toBeInTheDocument()

  // Corrigir a série feita não perde o descanso nem a vez da próxima.
  await user.click(screen.getByRole('button', { name: 'Corrigir série 1, feita: 9 × 22' }))
  const reps = screen.getByLabelText('Repetições')
  await user.clear(reps)
  await user.type(reps, '12')
  await settle()
  await user.click(screen.getByRole('button', { name: 'Salvar série 1' }))
  expect(await screen.findByRole('button', { name: 'Corrigir série 1, feita: 12 × 22' })).toBeInTheDocument()
  await settle()
  await user.click(screen.getByRole('button', { name: 'Começar série 2' }))
  await settle()
  await user.click(screen.getByRole('button', { name: 'Concluir série 2' }))

  // Acabou o exercício: o próximo já aparece durante o descanso.
  expect(await screen.findByRole('heading', { name: 'Crucifixo' })).toBeInTheDocument()
  expect(screen.getByText('Próximo exercício')).toBeInTheDocument()
  await settle()
  await user.click(screen.getByRole('button', { name: 'Começar série 1' }))
  await settle()
  await user.click(screen.getByRole('button', { name: 'Concluir série 1' }))

  expect(await screen.findByRole('heading', { name: 'Treino completo' })).toHaveFocus()
  await slide('Deslize para encerrar')
  await waitFor(() => expect(router.state.location.pathname).toBe('/treinos'))
  await waitFor(() => expect(h.db.tables.workout_sessions?.[0]?.finished_at).toBeTruthy())
  expect(h.db.tables.workout_sessions).toHaveLength(1)
  expect(h.db.tables.workout_sessions?.[0]?.entries).toMatchObject([
    { exercise: 'Supino', n: 1, reps: 12, kg: 22 },
    { exercise: 'Supino', n: 2, reps: 10, kg: 22 },
    { exercise: 'Crucifixo', n: 1, reps: 10, kg: 20 },
  ])
  await waitFor(() => expect(h.db.tables.workouts?.[0]?.exercises).toMatchObject([{ kg: 22 }, { kg: 20 }]))
  // O aviso passa da tela do treino para a página: o de antes some com ela.
  await screen.findByRole('heading', { level: 1, name: 'Treinos' })
  await waitFor(() => expect(screen.getByText(/A ficha ficou com as novas cargas/)).toBeInTheDocument())

  // "Desfazer" reabre o treino e devolve a carga.
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(() => expect(h.db.tables.workout_sessions?.[0]?.finished_at).toBeNull())
  await waitFor(() => expect(h.db.tables.workouts?.[0]?.exercises).toMatchObject([{ kg: 20 }, { kg: 20 }]))
  expect(await screen.findByRole('button', { name: 'Continuar treino' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Deslize para começar' })).not.toBeInTheDocument()
}, 20_000)

/** Um treino aberto há dez minutos, com a primeira série de Supino recém-feita. */
function addRunning(rest: number, secondsAgo = 0) {
  addWorkout('f1', 'Treino A', [{ ...press('Supino', 2), rest }, press('Crucifixo', 1)])
  addSession('aberto', 0, [{ ...press('Supino', 2), rest }, press('Crucifixo', 1)])
  const session = h.db.tables.workout_sessions?.[0] as Record<string, unknown>
  session.started_at = new Date(Date.now() - 600_000).toISOString()
  session.finished_at = null
  session.entries = [
    {
      exercise: 'Supino',
      name: 'Supino',
      n: 1,
      reps: 10,
      kg: 20,
      at: new Date(Date.now() - secondsAgo * 1000).toISOString(),
    },
  ]
}

it('quando o descanso acaba, os botões da série voltam sozinhos', async () => {
  addRunning(2)
  open('/treinos/andamento')
  expect(await screen.findByRole('img', { name: /^Descanso/ })).toBeInTheDocument()
  expect(
    await screen.findByRole('button', { name: 'Concluir série 2' }, { timeout: 4000 }),
  ).toBeInTheDocument()
  expect(screen.getByText(/Descanso encerrado/)).toHaveAttribute('role', 'status')
  expect(screen.queryByRole('img', { name: /^Descanso/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Mais 2 kg' })).toBeInTheDocument()
})

it('soma e tira tempo do descanso; tirar mais do que falta termina na hora', async () => {
  const user = userEvent.setup()
  addRunning(20)
  open('/treinos/andamento')
  await screen.findByRole('img', { name: /^Descanso: (19|20) segundos/ })
  await user.click(screen.getByRole('button', { name: /^\+15 s/ }))
  expect(await screen.findByRole('img', { name: /^Descanso: 3[45] segundos/ })).toBeInTheDocument()
  for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: /^−15 s/ }))
  expect(screen.getByRole('button', { name: 'Concluir série 2' })).toBeInTheDocument()
})

it('reabrir o app com o descanso vencido já mostra a série, sem aviso', async () => {
  addRunning(30, 120)
  open('/treinos/andamento')
  expect(await screen.findByRole('button', { name: 'Concluir série 2' })).toBeInTheDocument()
  expect(screen.queryByText(/Descanso encerrado/)).not.toBeInTheDocument()
})

it('a lista leva a outro exercício, guarda a observação e encerra antes do fim', async () => {
  const user = userEvent.setup()
  addRunning(90)
  const { router } = open('/treinos/andamento')
  await user.click(await screen.findByRole('button', { name: 'Exercícios e opções' }))
  let sheet = screen.getByRole('dialog', { name: 'Exercícios' })
  expect(within(sheet).getByRole('button', { name: 'Supino 2 × 10 · 20 kg 1 de 2' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await user.click(within(sheet).getByRole('button', { name: /^Crucifixo/ }))
  expect(screen.getByRole('heading', { name: 'Crucifixo' })).toBeInTheDocument()
  // Foi para outro exercício: o descanso não prende.
  expect(screen.getByRole('button', { name: 'Concluir série 1' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Exercícios e opções' }))
  sheet = screen.getByRole('dialog', { name: 'Exercícios' })
  await user.click(within(sheet).getByRole('button', { name: 'Anotar observação' }))
  await user.type(screen.getByLabelText('Observação'), 'Banco na altura 4')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(h.db.tables.workout_sessions?.[0]?.notes).toBe('Banco na altura 4'))

  await user.click(screen.getByRole('button', { name: 'Exercícios e opções' }))
  await user.click(screen.getByRole('button', { name: 'Encerrar agora' }))
  expect(router.state.location.pathname).toBe('/treinos')
  await waitFor(() => expect(h.db.tables.workout_sessions?.[0]?.finished_at).toBeTruthy())
})

it('o dashboard mostra a próxima ficha do rodízio e some sem fichas', async () => {
  addWorkout('f1', 'Treino A', [press('Supino', 2)], 1)
  addWorkout('f2', 'Treino B', [press('Remada', 2)], 2)
  h.db.tables.workout_sessions = [
    {
      id: 's1',
      user_id: 'u1',
      workspace_id: 'w1',
      workout_id: 'f1',
      name: 'Treino A',
      plan: [],
      entries: [],
      notes: '',
      started_at: new Date(Date.now() - 86_400_000).toISOString(),
      finished_at: new Date(Date.now() - 84_000_000).toISOString(),
      deleted_at: null,
      created_at: STAMP,
      updated_at: STAMP,
    },
  ]
  open('/')
  const widget = await screen.findByRole('region', { name: 'Próximo treino' })
  expect(within(widget).getByText('Treino B')).toBeInTheDocument()
})

it('abrir o endereço sem treino em andamento leva às fichas', async () => {
  open('/treinos/andamento')
  expect(await screen.findByText('Nenhum treino em andamento')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver fichas' })).toHaveAttribute('href', '/treinos')
})

it('erro ao carregar mostra como tentar de novo', async () => {
  const user = userEvent.setup()
  addWorkout('f1', 'Treino A', [press('Supino', 2)])
  h.db.failNext.workouts = 'falhou'
  open('/treinos')
  await screen.findByText('Não deu para carregar os treinos')
  await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(await screen.findByRole('list', { name: 'Exercícios de Treino A' })).toBeInTheDocument()
})
