import { describe, expect, it } from 'vitest'

import { type PastDay } from './logic'
import { readNumbers, type Totals, totalsOf } from './numbers'

const MIN = 60_000
const week = (patch: Partial<Totals> = {}): Totals => ({
  tasks: 0,
  habits: 0,
  workouts: 0,
  study: 0,
  meetings: 0,
  notes: 0,
  ...patch,
})
const tasks = (...values: number[]) => values.map((n) => week({ tasks: n }))
const read = (weeks: Totals[], running = false) => readNumbers(weeks, { habitsAsked: 28, running })

describe('a frase da semana', () => {
  it('compara com a média das semanas anteriores', () => {
    expect(read(tasks(8, 8, 8, 8, 8, 12)).title).toBe('Mais tarefas do que o costume')
    expect(read(tasks(8, 8, 8, 8, 8, 4)).title).toBe('Menos tarefas do que o costume')
    expect(read(tasks(8, 8, 8, 8, 8, 9)).title).toBe('Uma semana dentro do costume')
  })

  it('junta o que subiu e o que caiu', () => {
    const before = week({ tasks: 8, study: 60 * MIN, workouts: 4, notes: 2 })
    const now = week({ tasks: 14, study: 120 * MIN, workouts: 1, notes: 2 })
    expect(read([before, before, before, before, before, now]).title).toBe(
      'Mais tarefas e estudo do que o costume, menos treinos',
    )
  })

  it('a semana que ainda corre não é cobrada pelo que falta', () => {
    expect(read(tasks(8, 8, 8, 8, 8, 2), true).title).toBe('A semana até agora')
    expect(read(tasks(8, 8, 8, 8, 8, 12), true).title).toBe('Mais tarefas do que o costume')
    expect(read(tasks(8, 8, 8, 8, 8, 2), true).metrics[0]?.change).toEqual({
      text: '8 na anterior',
      up: false,
    })
  })

  it('sem semanas para comparar, não inventa um costume', () => {
    expect(read(tasks(0, 0, 0, 0, 2, 9)).title).toBe('A semana em números')
    // O costume começa na primeira semana com registro: as vazias de antes não puxam a média.
    expect(read(tasks(0, 0, 0, 8, 8, 8)).title).toBe('Uma semana dentro do costume')
  })

  it('diferença pequena demais não é notícia', () => {
    const study = (minutes: number) => week({ study: minutes * MIN })
    expect(read([study(20), study(20), study(20), study(20), study(20), study(30)]).title).toBe(
      'Uma semana dentro do costume',
    )
  })
})

describe('os cartões', () => {
  it('assunto sem nenhum registro em seis semanas não aparece', () => {
    expect(read(tasks(1, 2, 3, 4, 5, 6)).metrics.map((m) => m.kind)).toEqual(['tasks'])
    expect(read(tasks(0, 0, 0, 0, 0, 0)).metrics).toEqual([])
  })

  it('cada um diz a unidade e a diferença', () => {
    const before = week({ tasks: 3, habits: 18, study: 145 * MIN, notes: 2 })
    const now = week({ tasks: 1, habits: 20, study: 200 * MIN, notes: 2 })
    const { metrics } = read([before, before, before, before, before, now])
    expect(metrics.map((m) => [m.texts[5], m.unit, m.change.text, m.change.up])).toEqual([
      ['1', 'tarefa', '2 a menos', false],
      ['20', 'de 28 hábitos', '2 a mais', true],
      ['3h20', 'de estudo', '55 min a mais', true],
      ['2', 'anotações', 'igual à anterior', false],
    ])
  })
})

it('compromisso de vários dias conta uma vez', () => {
  const day = (key: string): PastDay => ({
    day: '2026-12-21',
    tasks: [],
    milestones: [],
    workouts: [],
    study: 10 * MIN,
    meetings: [{ key, title: key, workspaceId: null }],
    notes: 1,
    late: [],
    code: [],
  })
  expect(totalsOf([day('viagem'), day('viagem'), day('dentista')], 5)).toEqual(
    week({ study: 30 * MIN, meetings: 2, notes: 3, habits: 5 }),
  )
})
