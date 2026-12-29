import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import { columnsOf, isLastOf, overLimit, roomText, tasksIn } from './columns'
import { type Clock, isClosed, nearestMilestone, sortViews, viewProject } from './overview'
import { projectLine } from './line'
import { AHEAD, draggedDay, mondaysOf, placeOf, spreadLabels, ticksOf } from './track'
import { type Milestone, type Project } from './types'
import { awayText, countdown, dueWords, progressText, projectHeadline, remainingText } from './words'

// Quarta, 23 dez 2026, 15:00 em São Paulo.
const clock: Clock = {
  now: new Date('2026-12-23T18:00:00Z'),
  today: '2026-12-23',
  timeZone: 'America/Sao_Paulo',
}
const day = (key: string) => `${key}T00:00:00.000Z`
const noon = (key: string) => `${key}T15:00:00.000Z`

let seq = 0
const project = (patch: Partial<Project> = {}) =>
  ({
    id: 'p1',
    name: 'Site novo',
    status: 'active',
    wip_limit: 3,
    archived_at: null,
    deleted_at: null,
    position: 1,
    created_at: noon('2026-10-01'),
    ...patch,
  }) as Project
const task = (patch: Partial<Task> = {}) => {
  seq += 1
  return {
    id: `t${seq}`,
    project_id: 'p1',
    milestone_id: null,
    parent_id: null,
    title: `Tarefa ${seq}`,
    status: 'todo',
    due_at: null,
    has_time: false,
    position: seq,
    completed_at: null,
    deleted_at: null,
    created_at: noon('2026-12-10'),
    ...patch,
  } as Task
}
const milestone = (id: string, due_on: string | null, patch: Partial<Milestone> = {}) =>
  ({
    id,
    project_id: 'p1',
    name: `Marco ${id}`,
    due_on,
    completed_at: null,
    deleted_at: null,
    position: 0,
    created_at: noon('2026-10-02'),
    ...patch,
  }) as Milestone
const view = (ms: Milestone[] = [], ts: Task[] = [], patch: Partial<Project> = {}) =>
  viewProject(project(patch), ms, ts, clock)

describe('o projeto num olhar', () => {
  it('o próximo marco é o aberto com a data mais perto; sem data vai para o fim', () => {
    const v = view([
      milestone('c', null),
      milestone('b', '2027-01-08'),
      milestone('a', '2027-01-01'),
      milestone('z', '2026-12-18', { completed_at: noon('2026-12-19') }),
    ])
    expect(v.milestones.map((m) => m.id)).toEqual(['z', 'a', 'b', 'c'])
    expect(v.nextMilestone?.id).toBe('a')
  })

  it('a próxima tarefa: em andamento, depois o prazo, depois a ordem do quadro', () => {
    const soon = task({ due_at: day('2026-12-24') })
    const doing = task({ status: 'doing' })
    const doingSoon = task({ status: 'doing', due_at: day('2026-12-30') })
    const first = task({ position: -1 })
    expect(view([], [soon, doing, doingSoon]).nextTask).toBe(doingSoon)
    expect(view([], [first, soon]).nextTask).toBe(soon)
    expect(view([], [task(), first]).nextTask).toBe(first)
    expect(view([], [task({ completed_at: noon('2026-12-20') })]).nextTask).toBeUndefined()
  })

  it('subtarefa e lixeira não contam como tarefa', () => {
    const v = view([], [task(), task({ parent_id: 'x' }), task({ deleted_at: noon('2026-12-20') })])
    expect(v.tasks).toHaveLength(1)
  })

  it('avisa a partir de 14 dias sem criar nem concluir nada', () => {
    const old = (patch: Partial<Task> = {}) => task({ created_at: noon('2026-11-01'), ...patch })
    expect(view([], [old({ completed_at: noon('2026-12-10') })]).quietDays).toBe(0)
    expect(view([], [old({ completed_at: noon('2026-12-09') })])).toMatchObject({
      quietDays: 14,
      lastNews: '2026-12-09',
    })
    // Concluir uma subtarefa ou um marco também é novidade.
    const parent = old()
    expect(
      view([], [parent, old({ parent_id: parent.id, completed_at: noon('2026-12-22') })]).quietDays,
    ).toBe(0)
    expect(view([milestone('a', null, { completed_at: noon('2026-12-20') })], [old()]).quietDays).toBe(0)
  })

  it('só o projeto em andamento é cobrado', () => {
    const old = [task({ created_at: noon('2026-11-01') })]
    expect(view([], old).quietDays).toBe(52)
    expect(view([], old, { status: 'paused' }).quietDays).toBe(0)
    expect(view([], old, { status: 'planning' }).quietDays).toBe(0)
    expect(view([], old, { archived_at: noon('2026-12-01') }).quietDays).toBe(0)
  })

  it('ordena pelo marco mais perto, com os pausados no fim', () => {
    const at = (id: string, due: string | null, patch: Partial<Project> = {}) =>
      viewProject(project({ id, ...patch }), due ? [milestone(id, due, { project_id: id })] : [], [], clock)
    const list = [
      at('sem', null),
      at('pausado', '2026-12-24', { status: 'paused' }),
      at('longe', '2027-02-01'),
      at('perto', '2026-12-30'),
    ]
    expect(sortViews(list).map((v) => v.project.id)).toEqual(['perto', 'longe', 'sem', 'pausado'])
    // O pausado também não entra na contagem do topo.
    expect(nearestMilestone(list)).toMatchObject({ day: '2026-12-30', soonAfter: 0 })
    expect(nearestMilestone([at('sem', null)])).toBeNull()
  })

  it('conta os marcos que caem até uma semana depois do primeiro', () => {
    const v = view([milestone('a', '2027-01-01'), milestone('b', '2027-01-08'), milestone('c', '2027-01-09')])
    expect(nearestMilestone([v])).toMatchObject({ day: '2027-01-01', soonAfter: 1 })
  })

  it('arquivado ou concluído é encerrado', () => {
    expect(isClosed(project())).toBe(false)
    expect(isClosed(project({ status: 'done' }))).toBe(true)
    expect(isClosed(project({ archived_at: noon('2026-12-01') }))).toBe(true)
  })
})

describe('a linha do tempo', () => {
  it('põe hoje a duas semanas do começo e o fim a seis semanas', () => {
    expect(placeOf('2026-12-09', clock.today, AHEAD)).toBe(0)
    expect(placeOf('2026-12-23', clock.today, AHEAD)).toBe(25)
    expect(placeOf('2027-02-03', clock.today, AHEAD)).toBe(100)
  })

  it('arrastar conta em dias inteiros e não passa de hoje para trás', () => {
    const at = { today: clock.today, ahead: AHEAD }
    // 560 px para 56 dias: 10 px por dia.
    expect(draggedDay('2027-01-01', 34, 560, at)).toBe('2027-01-04')
    expect(draggedDay('2027-01-01', -36, 560, at)).toBe('2026-12-28')
    expect(draggedDay('2027-01-01', -300, 560, at)).toBe('2026-12-23')
    expect(draggedDay('2027-01-01', 900, 560, at)).toBe('2027-02-03')
    expect(draggedDay('2027-01-01', 50, 0, at)).toBe('2027-01-01')
  })

  it('esconde a data da segunda que encosta em hoje', () => {
    const mondays = mondaysOf(clock.today, AHEAD)
    expect(mondays[0]?.day).toBe('2026-12-14')
    expect(mondays.find((m) => m.day === '2026-12-21')?.labeled).toBe(false)
    expect(mondays.find((m) => m.day === '2026-12-28')?.labeled).toBe(true)
  })

  it('a feita fica no dia em que terminou e a aberta no prazo', () => {
    const ticks = ticksOf(
      [
        task({ id: 'feita', due_at: day('2026-12-30'), completed_at: noon('2026-12-16') }),
        task({ id: 'aberta', due_at: day('2026-12-30') }),
        task({ id: 'junto', due_at: day('2026-12-30') }),
        task({ id: 'atrasada', due_at: day('2026-12-16') }),
        task({ id: 'sem-data' }),
        task({ id: 'fora', due_at: day('2027-06-01') }),
      ],
      clock,
      AHEAD,
    )
    expect(ticks).toEqual([
      { id: 'feita', left: 12.5, kind: 'done', index: 0 },
      { id: 'aberta', left: 37.5, kind: 'open', index: 0 },
      { id: 'junto', left: 37.5, kind: 'open', index: 1 },
      { id: 'atrasada', left: 12.5, kind: 'late', index: 1 },
    ])
  })

  it('os nomes ficam no centro, se afastam quando encostam e encurtam no aperto', () => {
    expect(spreadLabels([{ center: 100, width: 60 }], 600)).toEqual([{ left: 70, width: 60 }])
    // Na borda, o nome não sai da linha.
    expect(spreadLabels([{ center: 5, width: 60 }], 600)[0]?.left).toBe(0)
    const near = spreadLabels(
      [
        { center: 200, width: 80 },
        { center: 270, width: 80 },
      ],
      600,
    ) as [{ left: number; width: number }, { left: number; width: number }]
    expect(near[0].left + near[0].width).toBeLessThanOrEqual(near[1].left)
    expect(near.map((n) => n.width)).toEqual([80, 80])
    const tight = spreadLabels(
      [
        { center: 200, width: 160 },
        { center: 212, width: 160 },
      ],
      600,
    ) as typeof near
    expect(tight[0].width).toBeLessThan(160)
    expect(tight[0].left + tight[0].width).toBeLessThanOrEqual(tight[1].left)
  })
})

describe('as palavras', () => {
  it('conta os dias até o marco, o dia dele e o atraso', () => {
    expect(countdown('No ar', '2027-01-01', clock.today)).toEqual({
      led: '9',
      tone: 'lume',
      words: 'dias até',
      name: 'No ar',
    })
    expect(countdown('No ar', '2026-12-24', clock.today).words).toBe('dia até')
    expect(countdown('No ar', '2026-12-23', clock.today)).toMatchObject({ led: '0', words: 'dias: é hoje' })
    expect(countdown('No ar', '2026-12-20', clock.today)).toMatchObject({
      led: '3',
      tone: 'late',
      words: 'dias de atraso',
    })
    expect(
      ['2026-12-23', '2026-12-24', '2027-01-01', '2026-12-20'].map((d) => awayText(d, clock.today)),
    ).toEqual(['hoje', 'amanhã', 'em 9 dias', 'há 3 dias'])
  })

  it('diz o prazo com o mesmo atraso das outras telas', () => {
    const due = (patch: Partial<Task>) => dueWords(task(patch), clock)
    expect(due({})).toBeNull()
    expect(due({ due_at: day('2026-12-23') })).toEqual({ text: 'Hoje', tone: 'today' })
    expect(due({ due_at: day('2026-12-29') })).toEqual({ text: 'Terça', tone: 'plain' })
    expect(due({ due_at: day('2027-01-05') })).toEqual({ text: '5 jan', tone: 'plain' })
    expect(due({ due_at: day('2026-12-22') })).toEqual({ text: '! Ontem', tone: 'late' })
    expect(due({ due_at: day('2026-12-20') })).toEqual({ text: '! Atrasada, 20 dez', tone: 'late' })
    // Com hora: 10:00 já passou, 17:00 ainda não.
    expect(due({ due_at: '2026-12-23T13:00:00.000Z', has_time: true })).toEqual({
      text: '! Hoje 10:00',
      tone: 'late',
    })
    expect(due({ due_at: '2026-12-23T20:00:00.000Z', has_time: true })).toEqual({
      text: 'Hoje 17:00',
      tone: 'today',
    })
  })

  it('o progresso vem dos marcos ou, sem eles, das tarefas', () => {
    const done = { completed_at: noon('2026-12-20') }
    expect(progressText(view([milestone('a', null, done), milestone('b', null)], [task()]))).toBe(
      '1 de 2 marcos',
    )
    expect(progressText(view([milestone('a', null)]))).toBe('0 de 1 marco')
    expect(progressText(view([], [task(done), task(), task()]))).toBe('1 de 3 tarefas')
    expect(progressText(view())).toBe('Sem tarefas ainda')
  })

  it('diz o que falta num marco e quantas atrasaram', () => {
    expect(remainingText([], clock).text).toBe('Nenhuma tarefa ligada a ele')
    expect(remainingText([task({ completed_at: noon('2026-12-20') })], clock).text).toBe(
      'Todas as tarefas feitas',
    )
    expect(remainingText([task()], clock)).toEqual({ text: 'Falta 1 tarefa', late: 0 })
    expect(remainingText([task({ due_at: day('2026-12-20') }), task()], clock)).toEqual({
      text: 'Faltam 2 tarefas',
      late: 1,
    })
  })

  it('o número da página: marco com data, sem data, feito, todos feitos e sem marco', () => {
    const dated = milestone('a', '2027-01-01')
    const loose = milestone('b', null)
    const done = milestone('c', '2026-12-18', { completed_at: noon('2026-12-19') })
    const tasks = [task({ milestone_id: 'a' }), task({ milestone_id: 'b' }), task({ milestone_id: 'c' })]
    const say = (ms: Milestone[], chosen?: Milestone, ts = tasks) =>
      projectHeadline(view(ms, ts), chosen, clock)
    expect(say([dated, loose, done])).toMatchObject({
      said: { led: '9', name: 'Marco a' },
      note: { text: 'Falta 1 tarefa' },
    })
    expect(say([dated, loose], loose).said).toMatchObject({
      led: '1',
      tone: 'cool',
      words: 'tarefa aberta em',
    })
    expect(say([dated, done], done)).toMatchObject({
      said: { led: '1', words: 'tarefa em' },
      note: { text: 'Marco feito em 19 dez' },
    })
    expect(say([done])).toMatchObject({
      said: { led: '1/1', words: 'marco feito' },
      note: { text: 'Ainda 3 tarefas abertas' },
    })
    expect(say([], undefined, []).note.text).toBe('Escreva a primeira tarefa no quadro')
  })
})

describe('o quadro', () => {
  it('cada coluna na ordem dela; Feito começa pela mais recente', () => {
    const [a, b] = [task({ position: 2 }), task({ position: 1 })]
    const [old, recent] = [
      task({ status: 'done', completed_at: noon('2026-12-10') }),
      task({ status: 'done', completed_at: noon('2026-12-20') }),
    ]
    const columns = columnsOf([a, b, old, recent])
    expect(columns.todo).toEqual([b, a])
    expect(columns.done).toEqual([recent, old])
  })

  it('filtra por marco, e a tarefa de um marco excluído fica sem marco', () => {
    const [a, gone, none] = [task({ milestone_id: 'a' }), task({ milestone_id: 'x' }), task()]
    const ids = new Set(['a'])
    expect(tasksIn([a, gone, none], 'all', ids)).toHaveLength(3)
    expect(tasksIn([a, gone, none], 'a', ids)).toEqual([a])
    expect(tasksIn([a, gone, none], 'none', ids)).toEqual([gone, none])
  })

  it('diz quantas ainda cabem e só avisa quando passa', () => {
    expect([0, 1, 2, 3, 4].map((n) => roomText(3, n))).toEqual([
      'Cabem 3 aqui',
      'Cabem mais 2',
      'Cabe mais 1',
      null,
      null,
    ])
    expect(roomText(null, 0)).toBeNull()
    expect([overLimit(3, 3), overLimit(3, 4), overLimit(null, 9)]).toEqual([false, true, false])
  })

  it('sabe quando a tarefa é a última do marco', () => {
    const [a, b] = [task({ milestone_id: 'a' }), task({ milestone_id: 'a' })]
    expect(isLastOf(a, [a, b])).toBe(false)
    expect(isLastOf(a, [a, { ...b, completed_at: noon('2026-12-20') }])).toBe(true)
    expect(isLastOf(task(), [])).toBe(false)
  })
})

describe('um projeto em uma linha', () => {
  const line = (patch: Partial<Project>, marks: Milestone[] = [], tasks: Task[] = []) =>
    projectLine(project(patch), marks, tasks, clock)

  it('conta até o marco mais perto, com o nome dele', () => {
    expect(line({}, [milestone('b', '2027-01-20'), milestone('a', '2027-01-01')])).toBe('9 dias até Marco a')
    expect(line({}, [milestone('a', '2026-12-24')])).toBe('1 dia até Marco a')
    expect(line({}, [milestone('a', '2026-12-23')])).toBe('Hoje: Marco a')
    expect(line({}, [milestone('a', '2026-12-20')])).toMatch(/^3 dias/)
  })

  it('sem marco com data, conta as tarefas abertas', () => {
    expect(line({}, [], [task(), task({ completed_at: noon('2026-12-20'), status: 'done' })])).toBe(
      '1 tarefa aberta',
    )
    expect(line({})).toBe('Nenhuma tarefa aberta')
  })

  it('encerrado e arquivado dizem só isso', () => {
    expect(line({ status: 'done' }, [milestone('a', '2027-01-01')])).toBe('Concluído')
    expect(line({ archived_at: noon('2026-12-01') })).toBe('Arquivado')
  })
})
