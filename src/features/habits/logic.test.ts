import { describe, expect, it } from 'vitest'

import { addDays, weekdayOf } from '@/lib/dates'

import {
  askedOn,
  askedWeek,
  asksOn,
  canMark,
  daysByHabit,
  dayState,
  goalCount,
  goalPace,
  type GoalFacts,
  type HabitDays,
  pauseFrom,
  resumeOn,
  streakOf,
  streakText,
  weekCount,
  weekdayPattern,
  weekdayRates,
  weekOf,
  weekTally,
} from './logic'
import { type Goal } from './types'

/** Terça, 22 dez 2026. A semana (segunda a domingo) vai de 21 a 27. */
const TODAY = '2026-12-22'
const MONDAY = 1

const dec = (...days: number[]) => days.map((d) => `2026-12-${String(d).padStart(2, '0')}`)
const range = (from: number, to: number) => dec(...Array.from({ length: to - from + 1 }, (_, i) => from + i))
const habit = (patch: Omit<Partial<HabitDays>, 'done'> & { done?: string[] } = {}): HabitDays => ({
  frequency: 'daily',
  pauses: [],
  starts_on: '2026-12-01',
  ...patch,
  done: new Set(patch.done ?? []),
})
const streak = (h: HabitDays, today = TODAY) => streakOf(h, today, MONDAY)

describe('estado do dia', () => {
  it('todo dia: feito, faltou, hoje em aberto e o que ainda vem', () => {
    const h = habit({ done: dec(20) })
    expect(dayState(h, '2026-12-20', TODAY)).toBe('done')
    expect(dayState(h, '2026-12-21', TODAY)).toBe('missed')
    expect(dayState(h, TODAY, TODAY)).toBe('open')
    expect(dayState(h, '2026-12-23', TODAY)).toBe('future')
  })

  it('dias escolhidos: o dia livre não é falta', () => {
    const h = habit({ frequency: 'days:135' })
    expect(dayState(h, '2026-12-21', TODAY)).toBe('missed')
    expect(dayState(h, TODAY, TODAY)).toBe('off')
    expect(dayState(h, '2026-12-23', TODAY)).toBe('future')
  })

  it('por semana: nenhum dia é falta', () => {
    expect(dayState(habit({ frequency: 'week:3' }), '2026-12-21', TODAY)).toBe('open')
  })

  it('antes de existir não há falta, mas os últimos 7 dias dá para marcar', () => {
    const h = habit({ starts_on: TODAY })
    expect(dayState(h, '2026-12-21', TODAY)).toBe('open')
    expect(dayState(h, '2026-12-14', TODAY)).toBe('off')
  })

  it('marca hoje e até 7 dias para trás, nunca o futuro', () => {
    expect(['2026-12-14', '2026-12-15', TODAY, '2026-12-23'].map((d) => canMark(d, TODAY))).toEqual([
      false,
      true,
      true,
      false,
    ])
  })
})

describe('sequência', () => {
  it('conta dias seguidos e guarda a melhor; hoje por fazer não quebra', () => {
    const h = habit({ done: [...range(1, 10), ...range(12, 21)] })
    expect(streak(h)).toEqual({ current: 10, best: 10, bestOn: '2026-12-21', unit: 'day' })
    expect(streak(habit({ done: [...range(1, 12), ...range(20, 22)] }))).toMatchObject({
      current: 3,
      best: 12,
      bestOn: '2026-12-12',
    })
  })

  it('uma falta zera', () => {
    expect(streak(habit({ done: range(1, 20) }))).toMatchObject({ current: 0, best: 20 })
  })

  it('dias escolhidos: conta as vezes e ignora os dias livres', () => {
    // Seg, qua e sex: 14, 16, 18 e 21.
    const h = habit({ frequency: 'days:135', starts_on: '2026-12-14', done: dec(14, 16, 18, 21) })
    expect(streak(h)).toMatchObject({ current: 4, best: 4, unit: 'time' })
  })

  it('por semana: conta semanas cumpridas; a semana em curso só soma', () => {
    const done = dec(1, 3, 5, 7, 9, 11, 14, 15, 20)
    const h = habit({ frequency: 'week:3', starts_on: '2026-11-30', done })
    expect(streak(h)).toEqual({ current: 3, best: 3, bestOn: '2026-12-20', unit: 'week' })
    expect(streak({ ...h, done: new Set([...done, ...dec(21, 22, 23)]) }, '2026-12-23').current).toBe(4)
    expect(streak({ ...h, done: new Set(dec(1, 3, 5, 9)) })).toMatchObject({ current: 0, best: 1 })
  })

  it('por semana: começar no meio da semana não conta como semana perdida', () => {
    const h = habit({ frequency: 'week:2', starts_on: '2026-12-13', done: dec(13, 14, 15) })
    expect(streak(h).current).toBe(1)
  })

  it('pausa não quebra, nem no dia a dia nem por semana', () => {
    const pauses = [{ from: '2026-12-11', to: '2026-12-20' }]
    expect(streak(habit({ pauses, done: [...range(1, 10), ...dec(21, 22)] })).current).toBe(12)
    expect(
      streak(habit({ frequency: 'week:2', pauses, starts_on: '2026-11-30', done: dec(1, 2, 7, 8, 21, 22) }))
        .current,
    ).toBe(3)
  })

  it('dia marcado antes de o hábito existir continua a sequência', () => {
    expect(streak(habit({ starts_on: TODAY, done: dec(21, 22) })).current).toBe(2)
  })
})

describe('pausar e retomar', () => {
  it('pausa hoje, ou amanhã se hoje já foi feito', () => {
    expect(pauseFrom(habit(), TODAY)).toEqual([{ from: TODAY, to: null }])
    expect(pauseFrom(habit({ done: [TODAY] }), TODAY)).toEqual([{ from: '2026-12-23', to: null }])
  })

  it('retomar fecha ontem; pausa que não valeu nenhum dia some', () => {
    expect(resumeOn([{ from: '2026-12-10', to: null }], TODAY)).toEqual([
      { from: '2026-12-10', to: '2026-12-21' },
    ])
    expect(resumeOn([{ from: TODAY, to: null }], TODAY)).toEqual([])
  })

  it('pausar de novo no mesmo dia continua a mesma pausa', () => {
    const pauses = resumeOn([{ from: '2026-12-10', to: null }], TODAY)
    expect(pauseFrom(habit({ pauses }), TODAY)).toEqual([{ from: '2026-12-10', to: null }])
  })
})

describe('textos', () => {
  const text = (h: HabitDays) => streakText(h, TODAY, MONDAY)
  it('diz a sequência ou quando recomeça', () => {
    expect(text(habit({ done: range(11, 22) }))).toBe('12 dias seguidos')
    expect(text(habit({ done: dec(22) }))).toBe('1 dia seguido')
    expect(text(habit({ frequency: 'days:135', done: dec(18) }))).toBe('Recomeça na quarta')
    expect(text(habit({ frequency: 'days:6', done: dec(12) }))).toBe('Recomeça no sábado')
    expect(text(habit({ done: dec(20) }))).toBe('Recomeça hoje')
    expect(text(habit({ frequency: 'days:3' }))).toBe('Começa na quarta')
    expect(text(habit({ frequency: 'week:3', done: dec(21) }))).toBe('Faltam 2 nesta semana')
    expect(text(habit({ pauses: [{ from: '2026-12-20', to: null }] }))).toBe('Pausado')
  })
})

describe('semana', () => {
  const week = weekOf(TODAY, MONDAY)
  it('a semana segue o perfil', () => {
    expect([week[0], week[6]]).toEqual(['2026-12-21', '2026-12-27'])
    expect(weekOf(TODAY, 0)[0]).toBe('2026-12-20')
  })

  it('conta a semana de cada tipo', () => {
    expect(weekCount(habit({ done: dec(21, 22) }), week)).toEqual({ done: 2, total: 7 })
    expect(weekCount(habit({ frequency: 'days:135' }), week)).toEqual({ done: 0, total: 3 })
    expect(weekCount(habit({ frequency: 'week:4', done: dec(21) }), week)).toEqual({ done: 1, total: 4 })
  })

  it('semana cumprida não pede mais nada; dia livre e pausa também não', () => {
    const asks = (h: HabitDays) => asksOn(h, TODAY, TODAY, MONDAY)
    expect(asks(habit({ frequency: 'week:2', done: dec(21) }))).toBe(true)
    expect(asks(habit({ frequency: 'week:1', done: dec(21) }))).toBe(false)
    expect(asks(habit({ frequency: 'week:1', done: dec(22) }))).toBe(true)
    expect(asks(habit({ frequency: 'days:135' }))).toBe(false)
    expect(asks(habit({ pauses: [{ from: TODAY, to: null }] }))).toBe(false)
  })

  it('por semana, o dia que passou só conta se foi feito', () => {
    const h = habit({ frequency: 'week:3', done: dec(21) })
    expect(asksOn(h, '2026-12-21', TODAY, MONDAY)).toBe(true)
    expect(asksOn(h, '2026-12-17', TODAY, MONDAY)).toBe(false)
    // Amanhã ainda pede, porque a semana não foi cumprida.
    expect(asksOn(h, '2026-12-23', TODAY, MONDAY)).toBe(true)
  })

  it('compara a semana até hoje com a passada até o mesmo dia', () => {
    const all = [habit({ done: range(12, 22) }), habit({ done: dec(14, 21, 22) })]
    expect(weekTally(all, TODAY, MONDAY)).toEqual({ now: 4, before: 3 })
  })
})

it('dois registros do mesmo dia são um dia; o desmarcado não conta', () => {
  const log = (day: string, deleted_at: string | null = null) => ({ habit_id: 'h', day, deleted_at })
  const days = daysByHabit([log(TODAY), log(TODAY), log('2026-12-21', '2026-12-22T00:00:00Z')])
  expect([...(days.get('h') ?? [])]).toEqual([TODAY])
})

describe('metas', () => {
  const goal = (patch: Partial<Goal>): Goal => ({
    id: 'g',
    user_id: 'u',
    workspace_id: 'w',
    name: 'Meta',
    target: 10,
    source: 'workouts',
    habit_id: null,
    project_id: null,
    starts_on: '2026-01-01',
    ends_on: '2026-12-31',
    deleted_at: null,
    created_at: '',
    updated_at: '',
    ...patch,
  })
  const task = (patch: Partial<GoalFacts['tasks'][number]>) => ({
    project_id: 'p',
    parent_id: null,
    completed_at: '2026-12-10T12:00:00Z',
    deleted_at: null,
    ...patch,
  })
  const facts: GoalFacts = {
    habitDays: (id) => new Set(id === 'h' ? ['2025-12-31', '2026-01-01', '2026-12-31', '2027-01-01'] : []),
    workoutDays: ['2025-12-30', '2026-03-01', '2026-03-01', '2027-01-02'],
    tasks: [
      task({}),
      task({ parent_id: 't1' }),
      task({ completed_at: null }),
      task({ deleted_at: '2026-12-11T00:00:00Z' }),
      task({ project_id: 'outro' }),
      // 31 dez, 23h em São Paulo: ainda é 2026.
      task({ completed_at: '2027-01-01T02:00:00Z' }),
    ],
    timeZone: 'America/Sao_Paulo',
  }

  it('conta só o que existe, dentro do período', () => {
    expect(goalCount(goal({}), facts)).toBe(2)
    expect(goalCount(goal({ ends_on: null }), facts)).toBe(3)
    expect(goalCount(goal({ source: 'habit', habit_id: 'h' }), facts)).toBe(2)
    expect(goalCount(goal({ source: 'project', project_id: 'p' }), facts)).toBe(2)
  })
})

describe('a semana somada, para a revisão', () => {
  const week = range(14, 20)

  it('soma o que cada hábito pedia e o que foi feito', () => {
    const all = [
      habit({ done: range(14, 18) }),
      habit({ frequency: 'week:3', done: dec(15) }),
      habit({ frequency: 'week:2', done: dec(14, 16, 18) }),
    ]
    // Todo dia pede 7; três vezes pede 3; duas vezes, mas feitas três, contam as três.
    expect(askedWeek(all, week)).toEqual({ done: 9, total: 13 })
  })

  it('dia antes do começo e dia pausado não pedem nada', () => {
    const paused = habit({ pauses: [{ from: '2026-12-16', to: '2026-12-17' }], done: dec(14) })
    expect(askedWeek([habit({ starts_on: '2026-12-19' })], week)).toEqual({ done: 0, total: 2 })
    expect(askedWeek([paused], week)).toEqual({ done: 1, total: 5 })
    expect(askedWeek([], week)).toEqual({ done: 0, total: 0 })
  })

  it('num dia, conta só os hábitos que valem nele', () => {
    const all = [habit({ done: dec(15) }), habit(), habit({ starts_on: '2026-12-20' })]
    expect(askedOn(all, '2026-12-15', TODAY, MONDAY)).toEqual({ done: 1, total: 2 })
  })
})

describe('o que os dias da semana dizem', () => {
  const pattern = (h: HabitDays) => weekdayPattern(h, weekdayRates(h, TODAY, MONDAY).rates)
  const all = Array.from({ length: 84 }, (_, i) => addDays(TODAY, -i))

  it('conta 12 semanas; hoje por fazer não pesa contra o dia', () => {
    const { rates, weeks } = weekdayRates(habit({ starts_on: '2026-01-01' }), TODAY, MONDAY)
    expect(weeks).toBe(12)
    expect(rates.map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(rates[0]).toEqual({ weekday: 1, done: 0, total: 12 })
    expect(rates[1]).toEqual({ weekday: 2, done: 0, total: 11 })
  })

  it('aponta o dia que mais escapa', () => {
    const done = all.filter((day) => weekdayOf(day) !== 3)
    expect(pattern(habit({ starts_on: '2026-01-01', done }))).toEqual({ kind: 'worst', weekdays: [3] })
    expect(pattern(habit({ starts_on: '2026-01-01', done: all }))).toEqual({ kind: 'even' })
  })

  it('por semana, mostra os dias de costume', () => {
    const done = all.filter((day) => [1, 4].includes(weekdayOf(day)))
    const h = habit({ frequency: 'week:2', starts_on: '2026-01-01', done })
    expect(pattern(h)).toEqual({ kind: 'usual', weekdays: [1, 4] })
  })

  it('com pouca história, ou um dia só, não aponta nenhum', () => {
    expect(pattern(habit({ starts_on: '2026-12-10' }))).toBeNull()
    expect(pattern(habit({ frequency: 'days:5', starts_on: '2026-01-01' }))).toBeNull()
  })
})

describe('ritmo da meta', () => {
  // Dez dias, de 18 a 27: hoje é o quinto.
  const goal = { target: 20, starts_on: '2026-12-18', ends_on: '2026-12-27' }
  it('compara com quem vai sempre no mesmo passo, sem cobrar o dia de hoje', () => {
    expect(goalPace(goal, 8, TODAY)).toEqual({ expected: 8, ahead: 0, daysLeft: 6 })
    expect(goalPace(goal, 11, TODAY)?.ahead).toBe(3)
    expect(goalPace(goal, 0, '2026-12-18')).toEqual({ expected: 0, ahead: 0, daysLeft: 10 })
  })
  it('sem fim, antes de começar ou depois de acabar, não há ritmo', () => {
    expect(goalPace({ ...goal, ends_on: null }, 8, TODAY)).toBeNull()
    expect(goalPace(goal, 0, '2026-12-17')).toBeNull()
    expect(goalPace(goal, 8, '2026-12-28')).toBeNull()
  })
})
