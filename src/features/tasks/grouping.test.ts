import { describe, expect, it } from 'vitest'

import { dueDay, groupTasks, isLate, matchesFilters, movedTo } from './grouping'
import { type Task } from './types'

const SP = 'America/Sao_Paulo'

let seq = 0
function task(patch: Partial<Task>): Task {
  seq += 1
  return {
    id: `t${seq}`,
    user_id: 'u1',
    workspace_id: 'w1',
    project_id: null,
    course_id: null,
    milestone_id: null,
    parent_id: null,
    title: `Tarefa ${seq}`,
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    calendar: null,
    pull_number: null,
    pull_answered: false,
    recurrence: null,
    remind_before: null,
    remind_before_2: null,
    position: seq,
    completed_at: null,
    deleted_at: null,
    created_at: '2026-12-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
    ...patch,
  }
}
const day = (key: string) => `${key}T00:00:00+00:00`

const titlesByGroup = (result: ReturnType<typeof groupTasks>) =>
  Object.fromEntries(result.map((g) => [g.title, g.items.map((t) => t.title)]))

describe('agrupamento por prazo', () => {
  // Sábado, 19 dez 2026, 15:00 em São Paulo.
  const now = new Date('2026-12-19T18:00:00Z')

  it('separa atrasadas, hoje, um grupo por dia até uma semana, mais tarde e sem data', () => {
    const tasks = [
      task({ title: 'Fatura', due_at: day('2026-12-18') }),
      task({ title: 'Proposta', due_at: day('2026-12-19'), priority: 'high' }),
      task({ title: 'Compras', due_at: day('2026-12-19'), priority: 'low' }),
      task({ title: 'Revisão', due_at: '2026-12-20T13:00:00Z', has_time: true }),
      task({ title: 'Capítulo', due_at: day('2026-12-21') }),
      task({ title: 'Demo', due_at: day('2026-12-26') }),
      task({ title: 'Viagem', due_at: day('2026-12-27') }),
      task({ title: 'Documentos' }),
    ]
    expect(titlesByGroup(groupTasks(tasks, now, SP))).toEqual({
      Atrasadas: ['Fatura'],
      Hoje: ['Proposta', 'Compras'],
      Amanhã: ['Revisão'],
      Segunda: ['Capítulo'],
      Sábado: ['Demo'],
      'Mais tarde': ['Viagem'],
      'Sem data': ['Documentos'],
    })
  })

  it('grupos vazios não aparecem', () => {
    const result = groupTasks([task({ title: 'Só hoje', due_at: day('2026-12-19') })], now, SP)
    expect(result.map((g) => g.title)).toEqual(['Hoje'])
  })

  it('cada grupo diz a data do dia ou quantas são', () => {
    const tasks = [
      task({ due_at: day('2026-12-17') }),
      task({ due_at: day('2026-12-18') }),
      task({ due_at: day('2026-12-19') }),
      task({ due_at: day('2026-12-21') }),
      task({ due_at: day('2027-01-08') }),
      task({}),
    ]
    expect(groupTasks(tasks, now, SP).map((g) => [g.id, g.kind, g.note])).toEqual([
      ['overdue', 'overdue', '2'],
      ['2026-12-19', 'today', '19 dez'],
      ['2026-12-21', 'day', '21 dez'],
      ['later', 'later', '1'],
      ['none', 'none', '1'],
    ])
  })

  it('a feita hoje fica no fim de Hoje, com qualquer prazo; a de ontem sai da lista', () => {
    const done = (title: string, at: string, due: string | null) =>
      task({ title, due_at: due, status: 'done', completed_at: at })
    const result = groupTasks(
      [
        done('Cedo', '2026-12-19T12:00:00Z', day('2026-12-19')),
        done('Agora há pouco', '2026-12-19T17:00:00Z', day('2026-12-10')),
        done('Sem data', '2026-12-19T14:00:00Z', null),
        done('De ontem', '2026-12-18T12:00:00Z', day('2026-12-19')),
        task({ title: 'Aberta', due_at: day('2026-12-19'), priority: 'low' }),
      ],
      now,
      SP,
    )
    expect(titlesByGroup(result)).toEqual({ Hoje: ['Aberta', 'Agora há pouco', 'Sem data', 'Cedo'] })
  })

  it('mais tarde vem pela data, e sem data pela que espera há mais tempo', () => {
    const result = groupTasks(
      [
        task({ title: 'Fevereiro', due_at: day('2027-02-01'), priority: 'high' }),
        task({ title: 'Janeiro', due_at: day('2027-01-04') }),
        task({ title: 'Nova', created_at: '2026-12-19T12:00:00Z', priority: 'high' }),
        task({ title: 'Antiga', created_at: '2026-11-15T12:00:00Z' }),
      ],
      now,
      SP,
    )
    expect(titlesByGroup(result)).toEqual({
      'Mais tarde': ['Janeiro', 'Fevereiro'],
      'Sem data': ['Antiga', 'Nova'],
    })
  })

  it('subtarefas e excluídas ficam fora da lista', () => {
    const parent = task({ title: 'Mãe', due_at: day('2026-12-19') })
    const result = groupTasks(
      [
        parent,
        task({ title: 'Filha', parent_id: parent.id }),
        task({ title: 'Lixo', deleted_at: '2026-12-19T10:00:00Z' }),
      ],
      now,
      SP,
    )
    expect(titlesByGroup(result)).toEqual({ Hoje: ['Mãe'] })
  })

  it('ordena por prioridade, depois prazo, depois ordem manual', () => {
    const result = groupTasks(
      [
        task({ title: 'Média 2', position: 2, due_at: day('2026-12-19') }),
        task({ title: 'Média 1', position: 1, due_at: day('2026-12-19') }),
        task({ title: 'Alta tarde', priority: 'high', due_at: '2026-12-19T22:00:00Z', has_time: true }),
        task({ title: 'Alta cedo', priority: 'high', due_at: '2026-12-19T12:00:00Z', has_time: true }),
      ],
      now,
      SP,
    )
    expect(titlesByGroup(result).Hoje).toEqual(['Alta cedo', 'Alta tarde', 'Média 1', 'Média 2'])
  })
})

describe('virada de dia no fuso do usuário', () => {
  const evening = new Date('2026-12-20T02:30:00Z') // 19 dez, 23:30 em São Paulo
  const afterMidnight = new Date('2026-12-20T03:30:00Z') // 20 dez, 00:30 em São Paulo

  it('tarefa com hora às 22:00 locais ainda é de hoje, mesmo já sendo 20 dez em UTC', () => {
    const timed = task({ title: 'Ligar', due_at: '2026-12-20T01:00:00Z', has_time: true })
    expect(dueDay(timed, SP)).toBe('2026-12-19')
    expect(titlesByGroup(groupTasks([timed], evening, SP))).toEqual({ Hoje: ['Ligar'] })
    expect(isLate(timed, evening, SP)).toBe(true)
  })

  it('tarefa sem hora de 20 dez é amanhã às 23:30 e hoje depois da meia-noite local', () => {
    const dateOnly = task({ title: 'Revisão semanal', due_at: day('2026-12-20') })
    expect(titlesByGroup(groupTasks([dateOnly], evening, SP))).toEqual({ Amanhã: ['Revisão semanal'] })
    expect(titlesByGroup(groupTasks([dateOnly], afterMidnight, SP))).toEqual({ Hoje: ['Revisão semanal'] })
  })

  it('à meia-noite local, a tarefa de ontem vira atrasada', () => {
    const yesterday = task({ title: 'Planilha', due_at: day('2026-12-19') })
    expect(titlesByGroup(groupTasks([yesterday], evening, SP))).toEqual({ Hoje: ['Planilha'] })
    expect(titlesByGroup(groupTasks([yesterday], afterMidnight, SP))).toEqual({ Atrasadas: ['Planilha'] })
  })

  it('a feita fica em Hoje até a meia-noite local', () => {
    const done = task({ title: 'Feita às 23h', status: 'done', completed_at: '2026-12-20T02:00:00Z' })
    expect(titlesByGroup(groupTasks([done], evening, SP))).toEqual({ Hoje: ['Feita às 23h'] })
    expect(groupTasks([done], afterMidnight, SP)).toEqual([])
  })

  it('o mesmo instante cai em dias diferentes conforme o fuso do perfil', () => {
    const timed = task({ title: 'Reunião', due_at: '2026-12-19T16:00:00Z', has_time: true })
    const now = new Date('2026-12-19T15:30:00Z')
    expect(titlesByGroup(groupTasks([timed], now, SP))).toEqual({ Hoje: ['Reunião'] })
    // Em Tóquio já é 20 dez às 00:30 e a reunião é às 01:00 de 20 dez: hoje também.
    expect(titlesByGroup(groupTasks([timed], now, 'Asia/Tokyo'))).toEqual({ Hoje: ['Reunião'] })
    // Às 13:00 UTC em Tóquio ainda é 19 dez (22:00); a reunião (20 dez) é amanhã.
    expect(titlesByGroup(groupTasks([timed], new Date('2026-12-19T13:00:00Z'), 'Asia/Tokyo'))).toEqual({
      Amanhã: ['Reunião'],
    })
  })

  it('tarefa sem hora não muda de dia quando o fuso muda', () => {
    const dateOnly = task({ due_at: day('2026-12-19') })
    expect(dueDay(dateOnly, SP)).toBe('2026-12-19')
    expect(dueDay(dateOnly, 'Asia/Tokyo')).toBe('2026-12-19')
    expect(dueDay(dateOnly, 'Pacific/Honolulu')).toBe('2026-12-19')
  })
})

describe('filtros de visualização', () => {
  const now = new Date('2026-12-19T18:00:00Z')
  const overdue = task({ due_at: day('2026-12-18'), priority: 'high', workspace_id: 'w2' })
  const today = task({ due_at: day('2026-12-19') })
  const none = task({})

  it('foco de hoje = atrasadas + hoje', () => {
    expect([overdue, today, none].filter((t) => matchesFilters(t, { due: 'focus' }, now, SP))).toEqual([
      overdue,
      today,
    ])
  })

  it('em andamento = começadas e em revisão', () => {
    const moving = [task({ status: 'doing' }), task({ status: 'review' })]
    const done = task({ status: 'done', completed_at: '2026-12-19T12:00:00Z' })
    expect(
      [overdue, ...moving, done].filter((t) => matchesFilters(t, { status: ['doing', 'review'] }, now, SP)),
    ).toEqual(moving)
  })

  it('prioridade e espaço', () => {
    expect([overdue, today, none].filter((t) => matchesFilters(t, { priority: ['high'] }, now, SP))).toEqual([
      overdue,
    ])
    expect([overdue, today, none].filter((t) => matchesFilters(t, { workspace_id: 'w2' }, now, SP))).toEqual([
      overdue,
    ])
  })
})

describe('remarcar', () => {
  const morning = task({ due_at: '2026-12-18T12:00:00Z', has_time: true })
  const at = new Date('2026-12-21T15:00:00Z')

  it('leva o horário para o outro dia', () => {
    expect(movedTo(morning, '2026-12-22', SP)).toEqual({ due_at: '2026-12-22T12:00:00.000Z', has_time: true })
    expect(movedTo(morning, '2026-12-22', SP, at).has_time).toBe(true)
  })

  it('para hoje, a hora que já passou sai: senão continuaria atrasada', () => {
    const moved = movedTo(morning, '2026-12-21', SP, at)
    expect(moved).toEqual({ due_at: '2026-12-21T00:00:00.000Z', has_time: false })
    expect(isLate({ ...morning, ...moved }, at, SP)).toBe(false)
  })
})
