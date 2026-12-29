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
const taskRow = (id: string) => (h.db.tables.tasks ?? []).find((t) => t.id === id) as Row

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}

const list = () => screen.getByRole('region', { name: 'Lista de tarefas' })
const group = (title: string) => within(list()).queryByRole('region', { name: title })
const titlesIn = (title: string) => {
  const section = group(title)
  return section ? titlesOf(section) : []
}
const titlesOf = (section: HTMLElement) =>
  within(section)
    .getAllByRole('listitem')
    .map((li) => li.querySelector('[data-open] span')?.textContent)
/** As sem data ficam num bloco só delas, fora da lista. */
const noDate = () => screen.queryByRole('region', { name: /^Sem data/ })
const strip = () => screen.getByRole('region', { name: 'Duas semanas' })
const dayButton = (name: RegExp) => within(strip()).getByRole('button', { name })
const findGroup = async (title: string) =>
  within(await screen.findByRole('region', { name: 'Lista de tarefas' })).findByRole('region', {
    name: title,
  })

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
})

describe('lista de tarefas', () => {
  it('agrupa dia a dia: a feita fica no fim de Hoje e as sem data têm lugar próprio', async () => {
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-18'), priority: 'high' })
    addTask({ title: 'Revisar proposta', due_at: day('2026-12-19'), workspace_id: 'w2', priority: 'high' })
    addTask({ title: 'Lista de compras', due_at: day('2026-12-19'), priority: 'low' })
    addTask({ title: 'Revisão semanal', due_at: day('2026-12-20') })
    addTask({ title: 'Ler capítulo', due_at: day('2026-12-21') })
    addTask({ title: 'Renovar seguro', due_at: day('2027-01-30') })
    addTask({ title: 'Escolher nome', created_at: '2026-12-15T12:00:00.000Z' })
    addTask({ title: 'Ideia antiga', created_at: '2026-11-15T12:00:00.000Z' })
    addTask({ title: 'Já feita', status: 'done', completed_at: '2026-12-19T13:00:00.000Z' })
    signedInAt('/tarefas')

    expect(await findGroup('Hoje')).toBeInTheDocument()
    expect(
      within(list())
        .getAllByRole('heading', { level: 2 })
        .map((h2) => h2.textContent),
    ).toEqual(['Atrasadas', 'Hoje', 'Amanhã', 'Segunda', 'Mais tarde'])
    expect(titlesIn('Atrasadas')).toEqual(['Pagar fatura'])
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta', 'Lista de compras', 'Já feita'])
    expect(titlesIn('Amanhã')).toEqual(['Revisão semanal'])
    expect(titlesIn('Segunda')).toEqual(['Ler capítulo'])
    expect(titlesIn('Mais tarde')).toEqual(['Renovar seguro'])
    expect(titlesOf(noDate() as HTMLElement)).toEqual(['Ideia antiga', 'Escolher nome'])
    expect(within(noDate() as HTMLElement).getByText('há 34 dias')).toBeInTheDocument()

    expect(screen.getByText('8 abertas')).toBeInTheDocument()
    expect(strip()).toHaveTextContent('3 tarefas para hoje! 1 atrasada · 1 feita hoje')
    const late = within(group('Atrasadas') as HTMLElement)
    expect(late.getByRole('button', { name: 'Quando: Pagar fatura, ! Ontem' })).toHaveTextContent('! Ontem')
    expect(within(group('Hoje') as HTMLElement).getByText('↑')).toHaveTextContent('↑ Alta')
    expect(within(group('Hoje') as HTMLElement).getByText('✓ Feita')).toBeInTheDocument()
  })

  it('a hora que já passou conta como atrasada, em texto', async () => {
    // 15:00 agora; a tarefa era às 10:00.
    addTask({ title: 'Ligar para o banco', due_at: '2026-12-19T13:00:00.000Z', has_time: true })
    signedInAt('/tarefas')
    await screen.findByRole('region', { name: 'Lista de tarefas' })
    expect(await screen.findByRole('button', { name: /^Quando: Ligar para o banco/ })).toHaveTextContent(
      '! 10:00',
    )
  })

  it('a sidebar conta atrasadas + hoje no item Tarefas', async () => {
    addTask({ title: 'Atrasada', due_at: day('2026-12-18') })
    addTask({ title: 'Hoje', due_at: day('2026-12-19') })
    addTask({ title: 'Amanhã', due_at: day('2026-12-20') })
    signedInAt('/')
    const nav = screen.getByRole('navigation', { name: 'Seções' })
    expect(await within(nav).findByRole('link', { name: /Tarefas\s*2/ })).toBeInTheDocument()
  })

  it('os filtros mostram a contagem e valem para a lista e para as sem data', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-18'), priority: 'high' })
    addTask({ title: 'Revisar proposta', due_at: day('2026-12-19'), status: 'review' })
    addTask({ title: 'Ler capítulo', due_at: day('2026-12-21'), priority: 'high' })
    addTask({ title: 'Escolher nome' })
    signedInAt('/tarefas')
    const filter = await screen.findByRole('group', { name: 'Filtro' })
    expect(
      within(filter)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Todas 4', 'Alta 2', 'Em andamento 1', 'Salvar visualização'])
    await user.click(within(filter).getByRole('button', { name: 'Alta 2' }))
    expect(titlesIn('Atrasadas')).toEqual(['Pagar fatura'])
    expect(titlesIn('Segunda')).toEqual(['Ler capítulo'])
    expect(group('Hoje')).toBeNull()
    expect(noDate()).toBeNull()
    await user.click(within(filter).getByRole('button', { name: 'Em andamento 1' }))
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta'])
    expect(group('Atrasadas')).toBeNull()
  })

  it('no celular o filtro abre num menu e escolher fecha', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-19'), priority: 'high' })
    addTask({ title: 'Ler capítulo', due_at: day('2026-12-19') })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: 'Mostrar: Todas' }))
    const menu = screen.getByRole('dialog', { name: 'Mostrar' })
    await user.click(within(menu).getByRole('button', { name: 'Alta 1 tarefa' }))
    expect(screen.queryByRole('dialog', { name: 'Mostrar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mostrar: Alta' })).toBeInTheDocument()
    expect(titlesIn('Hoje')).toEqual(['Pagar fatura'])
  })

  it('o filtro global de espaço vale para a lista', async () => {
    addTask({ title: 'Pessoal hoje', due_at: day('2026-12-19') })
    addTask({ title: 'Trabalho hoje', due_at: day('2026-12-19'), workspace_id: 'w2' })
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    signedInAt('/tarefas')
    await findGroup('Hoje')
    expect(titlesIn('Hoje')).toEqual(['Trabalho hoje'])
    expect(screen.getByText('1 aberta')).toBeInTheDocument()
  })

  it('primeira tarefa: um exemplo preenche o campo e ela nasce no espaço filtrado', async () => {
    const user = userEvent.setup()
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    signedInAt('/tarefas')
    await screen.findByRole('heading', { name: 'Nada em Trabalho ainda' })
    expect(strip()).toHaveTextContent('Nada anotado ainda')
    await user.click(screen.getByRole('button', { name: 'Ligar para o dentista hoje !alta' }))
    expect(screen.getByText('↑ Alta')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(await findGroup('Hoje')).toBeInTheDocument()
    expect(titlesIn('Hoje')).toEqual(['Ligar para o dentista'])
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(1))
    expect(h.db.tables.tasks?.[0]).toMatchObject({
      title: 'Ligar para o dentista',
      workspace_id: 'w2',
      priority: 'high',
      due_at: day('2026-12-19'),
    })
    expect(String(h.db.tables.tasks?.[0]?.id)).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('escrever herda o filtro em uso, e o que foi escrito vale mais', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-19'), priority: 'high' })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: 'Alta 1' }))
    const field = screen.getByLabelText('Adicionar tarefa')
    await user.type(field, 'Enviar contrato{Enter}')
    expect(titlesOf(noDate() as HTMLElement)).toEqual(['Enviar contrato'])
    expect(field).toHaveValue('')
    await user.type(field, 'Regar plantas !baixa{Enter}')
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(3))
    expect(h.db.tables.tasks?.slice(1)).toMatchObject([
      { title: 'Enviar contrato', priority: 'high', due_at: null },
      { title: 'Regar plantas', priority: 'low' },
    ])
  })
})

describe('duas semanas', () => {
  it('cada dia diz o que tem: feitas e atrasadas no passado, abertas para a frente', async () => {
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-17') })
    addTask({ title: 'Feita quinta', status: 'done', completed_at: '2026-12-17T13:00:00.000Z' })
    // 23:30 de quinta em São Paulo já é sexta em UTC.
    addTask({ title: 'Feita tarde', status: 'done', completed_at: '2026-12-18T02:30:00.000Z' })
    addTask({ title: 'Ler capítulo', due_at: day('2026-12-21') })
    signedInAt('/tarefas')
    await screen.findByRole('region', { name: 'Lista de tarefas' })
    expect(dayButton(/^qui 17/)).toHaveAccessibleName('qui 17, 2 feitas, 1 atrasada')
    expect(dayButton(/^sex 18/)).toHaveAccessibleName('sex 18, 0 feitas')
    expect(dayButton(/^hoje/)).toHaveAccessibleName('hoje 19, 0 feitas, 0 abertas')
    expect(dayButton(/^seg 21/)).toHaveAccessibleName('seg 21, 1 aberta')
  })

  it('tocar num dia mostra só ele; escrever ali marca para ele', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Ler capítulo', due_at: day('2026-12-21') })
    addTask({ title: 'Escolher nome' })
    signedInAt('/tarefas')
    await screen.findByRole('region', { name: 'Lista de tarefas' })
    await user.click(dayButton(/^seg 21/))
    expect(dayButton(/^seg 21/)).toHaveAttribute('aria-pressed', 'true')
    expect(titlesIn('Segunda, 21 de dezembro')).toEqual(['Ler capítulo'])

    await user.click(dayButton(/^ter 22/))
    expect(screen.getByText('Dia livre')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Adicionar tarefa'), 'Comprar tinta{Enter}')
    expect(titlesIn('Terça, 22 de dezembro')).toEqual(['Comprar tinta'])
    await waitFor(() => expect(h.db.tables.tasks?.[2]).toMatchObject({ due_at: day('2026-12-22') }))
    // Quem escreveu o dia manda.
    await user.type(screen.getByLabelText('Adicionar tarefa'), 'Lavar o carro amanhã{Enter}')
    await waitFor(() => expect(h.db.tables.tasks?.[3]).toMatchObject({ due_at: day('2026-12-20') }))

    await user.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(titlesIn('Amanhã')).toEqual(['Lavar o carro'])
  })

  it('um dia que passou mostra o que foi feito nele', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Feita quinta', status: 'done', completed_at: '2026-12-17T13:00:00.000Z' })
    signedInAt('/tarefas')
    await screen.findByRole('region', { name: 'Lista de tarefas' })
    await user.click(dayButton(/^qui 17/))
    expect(titlesIn('Quinta, 17 de dezembro')).toEqual(['Feita quinta'])
    await user.click(dayButton(/^sex 18/))
    expect(screen.getByText('Nada feito nesse dia')).toBeInTheDocument()
    // Com filtro, o dia não é "livre": só não tem nada daquele filtro.
    await user.click(dayButton(/^dom 20/))
    await user.click(screen.getByRole('button', { name: 'Alta 0' }))
    expect(screen.getByText('Nada em “Alta” nesse dia')).toBeInTheDocument()
  })
})

describe('mudar o dia', () => {
  it('pela data: o menu diz o que cada dia tem, muda e desfaz', async () => {
    const user = userEvent.setup()
    // 17:00 em São Paulo: a hora fica.
    addTask({ id: 'p', title: 'Revisar proposta', due_at: '2026-12-19T20:00:00.000Z', has_time: true })
    addTask({ title: 'Regar plantas', due_at: day('2026-12-20') })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: /^Quando: Revisar proposta/ }))
    const menu = screen.getByRole('dialog', { name: 'Quando?' })
    expect(within(menu).getByRole('button', { name: /^Hoje/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(menu).getByRole('button', { name: 'Amanhã 1 tarefa' }))
    expect(screen.queryByRole('dialog', { name: 'Quando?' })).not.toBeInTheDocument()
    expect(titlesIn('Amanhã')).toContain('Revisar proposta')
    await waitFor(() =>
      expect(taskRow('p')).toMatchObject({ due_at: '2026-12-20T20:00:00.000Z', has_time: true }),
    )
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta'])
  })

  it('"Outro dia" no toque só vale depois de "Mudar"', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta' })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: 'Quando? Revisar proposta' }))
    const menu = screen.getByRole('dialog', { name: 'Quando?' })
    // O calendário do iPhone pode mandar hoje ao abrir.
    fireEvent.change(within(menu).getByLabelText('Outro dia'), { target: { value: '2026-12-19' } })
    expect(menu).toBeInTheDocument()
    expect(taskRow('p').due_at).toBeNull()
    fireEvent.change(within(menu).getByLabelText('Outro dia'), { target: { value: '2027-01-08' } })
    await user.click(within(menu).getByRole('button', { name: 'Mudar para 8 jan' }))
    expect(titlesIn('Mais tarde')).toEqual(['Revisar proposta'])
    await waitFor(() => expect(taskRow('p').due_at).toBe(day('2027-01-08')))
  })

  it('tirar a data leva para "Sem data"', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta', due_at: day('2026-12-19') })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: /^Quando: Revisar proposta/ }))
    await user.click(screen.getByRole('button', { name: /^Sem data/ }))
    expect(titlesOf(noDate() as HTMLElement)).toEqual(['Revisar proposta'])
    await waitFor(() => expect(taskRow('p')).toMatchObject({ due_at: null, has_time: false }))
  })

  it('"Passar para hoje" leva todas as atrasadas de uma vez', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Pagar fatura', due_at: day('2026-12-15') })
    addTask({ title: 'Ligar', due_at: day('2026-12-18') })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: 'Passar para hoje' }))
    expect(group('Atrasadas')).toBeNull()
    expect(titlesIn('Hoje')).toEqual(['Pagar fatura', 'Ligar'])
    await waitFor(() =>
      expect(h.db.tables.tasks).toMatchObject([{ due_at: day('2026-12-19') }, { due_at: day('2026-12-19') }]),
    )
  })
})

describe('concluir e desfazer', () => {
  it('concluir risca e leva para o fim de "Hoje"; "Desfazer" devolve', async () => {
    const user = userEvent.setup()
    addTask({ id: 'hoje', title: 'Revisar proposta', due_at: day('2026-12-19') })
    addTask({ title: 'Outra de hoje', due_at: day('2026-12-19'), priority: 'low' })
    signedInAt('/tarefas')
    await findGroup('Hoje')

    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Revisar proposta' }))
    expect(titlesIn('Hoje')).toEqual(['Outra de hoje', 'Revisar proposta'])
    expect(screen.getByRole('checkbox', { name: 'Reabrir: Revisar proposta' })).toBeChecked()
    expect(screen.getByText('Tarefa concluída.')).toBeInTheDocument()
    await waitFor(() => expect(taskRow('hoje')).toMatchObject({ status: 'done' }))
    expect(taskRow('hoje').completed_at).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta', 'Outra de hoje'])
    await waitFor(() => expect(taskRow('hoje')).toMatchObject({ status: 'todo', completed_at: null }))
  })

  it('reabrir pela bolinha', async () => {
    const user = userEvent.setup()
    addTask({
      id: 'feita',
      title: 'Já feita',
      due_at: day('2026-12-19'),
      status: 'done',
      completed_at: '2026-12-19T13:00:00.000Z',
    })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('checkbox', { name: 'Reabrir: Já feita' }))
    expect(screen.getByRole('checkbox', { name: 'Concluir: Já feita' })).not.toBeChecked()
    await waitFor(() => expect(taskRow('feita')).toMatchObject({ status: 'todo', completed_at: null }))
  })

  it('servidor recusou: a tarefa volta para a lista', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Revisar proposta', due_at: day('2026-12-19') })
    signedInAt('/tarefas')
    await findGroup('Hoje')
    h.db.failNext.tasks = 'sem conexão'
    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Revisar proposta' }))
    await waitFor(() => expect(h.db.failNext.tasks).toBeUndefined())
    expect(await screen.findByRole('checkbox', { name: 'Concluir: Revisar proposta' })).not.toBeChecked()
  })
})

describe('recorrência', () => {
  it('concluir uma recorrente gera a próxima ocorrência e "Desfazer" a remove', async () => {
    const user = userEvent.setup()
    addTask({
      id: 'fatura',
      title: 'Pagar fatura',
      due_at: day('2026-12-18'),
      recurrence: 'FREQ=MONTHLY;BYMONTHDAY=18',
      priority: 'high',
    })
    signedInAt('/tarefas')
    await findGroup('Atrasadas')

    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Pagar fatura' }))
    expect(group('Atrasadas')).toBeNull()
    expect(screen.getByText('Tarefa concluída. Próxima: 18 jan 2027.')).toBeInTheDocument()
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(2))
    const next = (h.db.tables.tasks ?? []).find((t) => t.id !== 'fatura') as Row
    expect(next).toMatchObject({
      title: 'Pagar fatura',
      due_at: '2027-01-18T00:00:00.000Z',
      has_time: false,
      recurrence: 'FREQ=MONTHLY;BYMONTHDAY=18',
      priority: 'high',
    })
    expect(next.completed_at ?? null).toBeNull()
    expect(titlesIn('Mais tarde')).toEqual(['Pagar fatura'])

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(next.deleted_at).toBeTruthy())
    expect(taskRow('fatura')).toMatchObject({ status: 'todo', completed_at: null })
    expect(titlesIn('Atrasadas')).toEqual(['Pagar fatura'])
    expect(group('Mais tarde')).toBeNull()
  })

  it('recorrente com hora mantém a hora local na próxima', async () => {
    const user = userEvent.setup()
    // Sábado 19 dez, 10:00 em São Paulo; toda semana aos sábados.
    addTask({
      id: 'rev',
      title: 'Revisão',
      due_at: '2026-12-19T13:00:00.000Z',
      has_time: true,
      recurrence: 'FREQ=WEEKLY;BYDAY=SA',
    })
    signedInAt('/tarefas')
    await findGroup('Hoje')
    await user.click(screen.getByRole('checkbox', { name: 'Concluir: Revisão' }))
    await waitFor(() => expect(h.db.tables.tasks).toHaveLength(2))
    const next = (h.db.tables.tasks ?? []).find((t) => t.id !== 'rev') as Row
    expect(next).toMatchObject({ due_at: '2026-12-26T13:00:00.000Z', has_time: true })
  })
})

describe('detalhes da tarefa', () => {
  it('abre pelo clique, edita propriedades e salva', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta', due_at: day('2026-12-19') })
    signedInAt('/tarefas')
    await user.click(await screen.findByRole('button', { name: /^Revisar proposta/ }))
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })

    await user.click(within(panel).getByRole('radio', { name: '↑ Alta' }))
    await user.click(within(panel).getByRole('radio', { name: 'Em andamento' }))
    await user.selectOptions(within(panel).getByLabelText('Espaço'), 'w2')
    await user.selectOptions(within(panel).getByLabelText('Repetição'), 'FREQ=WEEKLY;BYDAY=SA')
    await waitFor(() =>
      expect(taskRow('p')).toMatchObject({
        priority: 'high',
        status: 'doing',
        workspace_id: 'w2',
        recurrence: 'FREQ=WEEKLY;BYDAY=SA',
      }),
    )
    expect(within(panel).getByText('Salvo')).toBeInTheDocument()
    expect(within(panel).getByLabelText('Lembrete')).toBeEnabled()

    const title = within(panel).getByLabelText('Título')
    await user.clear(title)
    await user.type(title, 'Revisar proposta final{Enter}')
    await waitFor(() => expect(taskRow('p').title).toBe('Revisar proposta final'))
  })

  it('prazo com hora fica no fuso do perfil', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Ligar para o cliente' })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    const date = within(panel).getByLabelText('Dia')
    await user.type(date, '2026-12-20')
    await waitFor(() =>
      expect(taskRow('p')).toMatchObject({ due_at: '2026-12-20T00:00:00.000Z', has_time: false }),
    )
    const time = within(panel).getByLabelText('Hora')
    await user.type(time, '17:00')
    // 17:00 em São Paulo = 20:00 UTC.
    await waitFor(() =>
      expect(taskRow('p')).toMatchObject({ due_at: '2026-12-20T20:00:00.000Z', has_time: true }),
    )
  })

  it('subtarefas: adicionar, concluir e progresso na lista', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta', due_at: day('2026-12-19') })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    await user.type(within(panel).getByLabelText('Nova subtarefa'), 'Revisar escopo{Enter}')
    await user.type(within(panel).getByLabelText('Nova subtarefa'), 'Ajustar preço{Enter}')
    expect(await within(panel).findByText('0 de 2')).toBeInTheDocument()
    await user.click(within(panel).getByRole('checkbox', { name: 'Revisar escopo' }))
    expect(within(panel).getByText('1 de 2')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Fechar detalhes' }))
    expect(within(list()).getByRole('button', { name: /^Revisar proposta/ })).toHaveTextContent(
      '1 de 2 subtarefas',
    )
    await waitFor(() => expect((h.db.tables.tasks ?? []).filter((t) => t.parent_id === 'p')).toHaveLength(2))
    // Subtarefa não aparece como tarefa solta na lista.
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta'])
  })

  it('notas salvam sozinhas depois de parar de digitar', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta' })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    await user.type(within(panel).getByLabelText('Notas da tarefa'), 'MVP enxuto')
    await waitFor(() => expect(taskRow('p').notes).toBe('MVP enxuto'), { timeout: 2000 })
  })

  it('fechar o painel no meio da frase não perde as notas nem o título', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta' })
    const { router } = signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    await user.type(within(panel).getByLabelText('Notas da tarefa'), 'MVP')
    await user.type(within(panel).getByLabelText('Título'), ' final')
    await act(() => router.navigate('/tarefas'))
    await waitFor(() => expect(taskRow('p')).toMatchObject({ notes: 'MVP', title: 'Revisar proposta final' }))
  })

  it('concluir pelo painel; feita, ele oferece reabrir', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta', due_at: day('2026-12-18') })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    expect(within(panel).getByText('! Venceu ontem')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Concluir' }))
    expect(within(panel).getByRole('button', { name: '✓ Feita. Reabrir' })).toBeInTheDocument()
    expect(within(panel).queryByText('! Venceu ontem')).not.toBeInTheDocument()
    await waitFor(() => expect(taskRow('p').status).toBe('done'))
  })

  it('dia rápido e "Sem data" pelo painel', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta' })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    expect(within(panel).queryByLabelText('Lembrete')).not.toBeInTheDocument()
    expect(within(panel).getByText(/Com um dia marcado, dá para repetir/)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Amanhã' }))
    await waitFor(() => expect(taskRow('p').due_at).toBe(day('2026-12-20')))
    expect(within(panel).getByLabelText('Lembrete')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Sem data' }))
    await waitFor(() => expect(taskRow('p').due_at).toBeNull())
  })

  it('excluir manda para a lixeira e "Desfazer" traz de volta', async () => {
    const user = userEvent.setup()
    addTask({ id: 'p', title: 'Revisar proposta', due_at: day('2026-12-19') })
    addTask({ title: 'Outra', due_at: day('2026-12-20') })
    signedInAt('/tarefas?tarefa=p')
    const panel = await screen.findByRole('dialog', { name: 'Detalhes da tarefa' })
    await user.click(within(panel).getByRole('button', { name: 'Excluir tarefa' }))
    expect(group('Hoje')).toBeNull()
    await waitFor(() => expect(taskRow('p').deleted_at).toBeTruthy())
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(titlesIn('Hoje')).toEqual(['Revisar proposta'])
    await waitFor(() => expect(taskRow('p').deleted_at).toBeNull())
  })
})

describe('visualizações salvas', () => {
  it('salva a visualização atual com o espaço e permite excluir', async () => {
    const user = userEvent.setup()
    addTask({ title: 'Urgente', due_at: day('2026-12-19'), workspace_id: 'w2', priority: 'high' })
    useWorkspaceFilterStore.setState({ filter: 'w2' })
    signedInAt('/tarefas')
    const views = await screen.findByRole('group', { name: 'Filtro' })
    await user.click(within(views).getByRole('button', { name: 'Alta 1' }))
    await user.click(within(views).getByRole('button', { name: 'Salvar visualização' }))
    const name = screen.getByLabelText('Nome da visualização')
    expect(name).toHaveValue('Trabalho, Alta')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(within(views).getByRole('button', { name: /Trabalho, Alta/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await waitFor(() => expect(h.db.tables.saved_views).toHaveLength(1))
    expect(h.db.tables.saved_views?.[0]).toMatchObject({
      entity: 'tasks',
      name: 'Trabalho, Alta',
      filters: { priority: ['high'], workspace_id: 'w2' },
    })

    await user.click(screen.getByRole('button', { name: 'Excluir “Trabalho, Alta”' }))
    expect(within(views).queryByRole('button', { name: /Trabalho, Alta/ })).not.toBeInTheDocument()
    expect(within(views).getByRole('button', { name: /Todas/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
