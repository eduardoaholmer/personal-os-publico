import { describe, expect, it } from 'vitest'

import { type Doubt, type Exam, insights } from './insights'
import { forecastText, hours, hoursClock, paceText, timer, weekTitle } from './labels'
import {
  adjustPatch,
  averageLessonMs,
  bestStreak,
  currentStreak,
  finishPatch,
  forecast,
  lastDayOf,
  LONG_MS,
  MINUTE,
  modulesOf,
  msByDay,
  nextUp,
  paceOf,
  pausePatch,
  resumePatch,
  startingAt,
  studiedMs,
  weekOf,
  weekView,
  withDone,
  yearView,
} from './logic'
import { type Block, type Course, type Lesson, type StudySession } from './types'

const TZ = 'America/Sao_Paulo'
const TODAY = '2026-12-23'
/** 18h do dia 23 em São Paulo. */
const NOW = Date.parse('2026-12-23T21:00:00Z')

const lesson = (id: string, module: string, done?: string): Lesson => ({
  id,
  module,
  title: `Aula ${id}`,
  done_at: done ? `${done}T15:00:00.000Z` : null,
})

const course = (id: string, lessons: Lesson[], extra: Partial<Course> = {}): Course => ({
  id,
  user_id: 'u1',
  workspace_id: 'w1',
  name: `Curso ${id}`,
  kind: 'online',
  art: 'livros',
  lessons,
  position: 0,
  archived_at: null,
  deleted_at: null,
  created_at: '2026-11-01T12:00:00.000Z',
  updated_at: '2026-11-01T12:00:00.000Z',
  ...extra,
})

let seq = 0
/** Um estudo que começou neste horário de Brasília e durou tantos minutos. */
const session = (at: string, minutes: number, extra: Partial<StudySession> = {}): StudySession => {
  const start = Date.parse(`${at}:00-03:00`)
  return {
    id: `s${(seq += 1)}`,
    user_id: 'u1',
    course_id: 'c1',
    lesson_id: null,
    started_at: new Date(start).toISOString(),
    paused_at: null,
    paused_ms: 0,
    finished_at: new Date(start + minutes * MINUTE).toISOString(),
    completed: false,
    deleted_at: null,
    created_at: new Date(start).toISOString(),
    updated_at: new Date(start).toISOString(),
    ...extra,
  }
}

const block = (courseId: string, day: string, from: string, to: string): Block => ({
  key: `${courseId}:${day}`,
  courseId,
  day,
  startsAt: Date.parse(`${day}T${from}:00-03:00`),
  endsAt: Date.parse(`${day}T${to}:00-03:00`),
  path: '',
})

describe('cronômetro', () => {
  const running = session('2026-12-23T17:00', 0, { finished_at: null })

  it('conta com o app fechado e desconta a pausa', () => {
    expect(studiedMs(running, NOW)).toBe(60 * MINUTE)
    const paused = { ...running, ...pausePatch(NOW) }
    expect(studiedMs(paused, NOW + 30 * MINUTE)).toBe(60 * MINUTE)
    const back = { ...paused, ...resumePatch(paused, NOW + 30 * MINUTE) }
    expect(back.paused_at).toBeNull()
    expect(studiedMs(back, NOW + 40 * MINUTE)).toBe(70 * MINUTE)
  })

  it('encerrar em pausa vale até a pausa', () => {
    const paused = { ...running, ...pausePatch(NOW) }
    const done = { ...paused, ...finishPatch(paused, NOW + 60 * MINUTE) }
    expect(studiedMs(done, 0)).toBe(60 * MINUTE)
    expect(done.paused_at).toBeNull()
  })

  it('relógio atrasado não deixa o fim antes do início', () => {
    const start = Date.parse(running.started_at)
    expect(finishPatch(running, start - 5000).finished_at).toBe(running.started_at)
  })

  it('esqueceu ligado: fica com o tempo que a pessoa disse', () => {
    const later = NOW + 14 * 60 * MINUTE
    expect(studiedMs(running, later)).toBeGreaterThan(LONG_MS)
    const fixed = { ...running, ...adjustPatch(running, 45, later) }
    expect(studiedMs(fixed, later + 10 * MINUTE)).toBe(45 * MINUTE)
    const paused = { ...running, ...pausePatch(NOW) }
    expect(studiedMs({ ...paused, ...adjustPatch(paused, 30, later) }, later)).toBe(30 * MINUTE)
  })

  it('textos do tempo', () => {
    expect([0, 20_000, 45 * MINUTE, 154 * MINUTE, 360 * MINUTE].map(hours)).toEqual([
      '0 min',
      'menos de 1 min',
      '45 min',
      '2h34',
      '6h',
    ])
    expect(hoursClock(130 * MINUTE)).toBe('2:10')
    expect([10_000, 24 * MINUTE + 10_000, 64 * MINUTE + 10_000].map(timer)).toEqual([
      '0:10',
      '24:10',
      '1:04:10',
    ])
  })
})

describe('aulas', () => {
  const list = [lesson('a', 'Um', TODAY), lesson('b', 'Um'), lesson('c', 'Dois')]

  it('agrupa por módulo e conta as feitas', () => {
    expect(modulesOf(list).map((m) => [m.name, m.done, m.lessons.length])).toEqual([
      ['Um', 1, 2],
      ['Dois', 0, 1],
    ])
  })

  it('curso já começado não vira ritmo', () => {
    const started = course(
      'c1',
      startingAt(
        list.map((l) => ({ ...l, done_at: null })),
        'c',
        '2026-12-23T12:00:00Z',
      ),
    )
    expect(started.lessons.map((l) => Boolean(l.done_at))).toEqual([true, true, false])
    expect(paceOf(started, TODAY, TZ).lessons).toBe(0)
    // Marcar de novo à mão passa a contar.
    const again = withDone(withDone(started.lessons, 'a', null), 'a', '2026-12-23T12:00:00Z')
    expect(paceOf({ ...started, lessons: again }, TODAY, TZ).lessons).toBe(1)
  })

  it('média por aula soma as vezes em que ela foi estudada', () => {
    const sessions = [
      session('2026-12-20T10:00', 20, { lesson_id: 'a' }),
      session('2026-12-21T10:00', 30, { lesson_id: 'a', completed: true }),
      session('2026-12-22T10:00', 30, { lesson_id: 'b', completed: true }),
      session('2026-12-22T12:00', 90, { lesson_id: 'c' }),
      session('2026-12-22T14:00', 0, { lesson_id: 'd', completed: true }),
    ]
    expect(averageLessonMs(sessions, 'c1')).toBe(40 * MINUTE)
    expect(averageLessonMs(sessions, 'outro')).toBeNull()
  })
})

describe('ritmo e previsão', () => {
  it('quatro semanas: aulas por semana e o mês em que acaba', () => {
    const done = [
      '2026-11-20',
      '2026-11-28',
      '2026-12-05',
      '2026-12-10',
      '2026-12-15',
      '2026-12-18',
      '2026-12-20',
      '2026-12-22',
    ]
    const c = course('c1', [
      ...done.map((d, i) => lesson(`d${i}`, '', d)),
      ...[1, 2, 3, 4, 5, 6].map((i) => lesson(`p${i}`, '')),
    ])
    const pace = paceOf(c, TODAY, TZ)
    expect(pace).toEqual({ lessons: 7, weeks: 4, perWeek: 1.75 })
    expect(paceText(pace)).toBe('2 aulas por semana')
    expect(forecast(c, pace, TODAY)).toBe('2027-01-16')
    expect(forecastText('2027-01-16', TODAY)).toBe('termina em janeiro')
    expect(forecastText('2026-12-30', TODAY)).toBe('termina este mês')
    expect(forecastText('2028-03-02', TODAY)).toBe('termina em março de 2028')
  })

  it('curso que começou ontem conta como uma semana', () => {
    const c = course('c1', [lesson('a', '', '2026-12-22'), lesson('b', '', '2026-12-22'), lesson('c', '')])
    expect(paceOf(c, TODAY, TZ)).toEqual({ lessons: 2, weeks: 1, perWeek: 2 })
  })

  it('menos de uma por semana aparece como contagem', () => {
    expect(paceText({ lessons: 2, weeks: 4, perWeek: 0.5 })).toBe('2 aulas em 4 semanas')
  })

  it('o último dia vale por estudo ou por aula marcada', () => {
    const c = course('c1', [lesson('a', '', '2026-12-10')])
    expect(lastDayOf(c, [], TZ)).toBe('2026-12-10')
    expect(lastDayOf(c, [session('2026-12-14T22:30', 20)], TZ)).toBe('2026-12-14')
    expect(lastDayOf(course('c2', []), [], TZ)).toBeNull()
  })
})

describe('semana', () => {
  const week = weekOf(TODAY, 1)

  it('soma o estudado e o que ainda vem dos blocos', () => {
    const sessions = [session('2026-12-21T09:00', 80), session('2026-12-22T09:00', 50)]
    const blocks = [
      block('c1', '2026-12-22', '08:00', '09:00'),
      block('c1', '2026-12-23', '17:30', '18:30'),
      block('c1', '2026-12-26', '09:00', '11:00'),
      block('c1', '2026-12-28', '09:00', '11:00'),
    ]
    const view = weekView(week, msByDay(sessions, TZ), blocks, NOW)
    expect(hours(view.studied)).toBe('2h10')
    // Meia hora do bloco de agora e as duas horas de sábado; o de segunda é da outra semana.
    expect(hours(view.closing)).toBe('4h40')
    expect(view.days.map((d) => [hours(d.studied), hours(d.planned)]).slice(0, 3)).toEqual([
      ['1h20', '0 min'],
      ['50 min', '1h'],
      ['0 min', '1h'],
    ])
  })

  it('estudo depois das 21h continua no dia de Brasília', () => {
    expect([...msByDay([session('2026-12-22T23:30', 60)], TZ).keys()]).toEqual(['2026-12-22'])
  })

  it('título', () => {
    expect(weekTitle('2026-12-21')).toBe('21 a 27 dez')
    expect(weekTitle('2026-12-28')).toBe('28 dez a 3 jan')
  })
})

describe('o ano', () => {
  it('53 semanas até hoje, com o futuro separado', () => {
    const byDay = new Map([
      ['2026-12-21', 80 * MINUTE],
      ['2026-12-22', 50 * MINUTE],
      ['2026-12-10', 20 * MINUTE],
      ['2026-12-11', 120 * MINUTE],
      ['2026-12-12', 30 * MINUTE],
      ['2025-01-02', 30 * MINUTE],
    ])
    const year = yearView(byDay, TODAY, 1)
    expect(year.weeks).toHaveLength(53)
    expect(year.weeks[0]?.[0]?.day).toBe('2025-12-22')
    expect(year.weeks.at(-1)?.map((d) => [d.state, d.level])).toEqual([
      ['past', 3],
      ['past', 2],
      ['today', 0],
      ['future', 0],
      ['future', 0],
      ['future', 0],
      ['future', 0],
    ])
    expect([year.days, hours(year.ms), year.current, year.best]).toEqual([5, '5h', 2, 3])
  })

  it('a sequência de agora perdoa o dia que ainda não acabou', () => {
    expect(currentStreak(new Set(['2026-12-22', '2026-12-21']), TODAY)).toBe(2)
    expect(currentStreak(new Set(['2026-12-21']), TODAY)).toBe(0)
    expect(bestStreak(new Set())).toBe(0)
  })
})

describe('próxima aula', () => {
  const logic = course('c1', [lesson('a', '', TODAY), lesson('b', ''), lesson('c', '')])
  const english = course('c2', [lesson('x', '')])
  const over = course('c3', [lesson('z', '', TODAY)])
  const sessions = [
    session('2026-12-22T09:00', 30, { course_id: 'c3' }),
    session('2026-12-21T09:00', 30, { course_id: 'c2' }),
  ]

  it('o bloco de hoje manda; sem ele, o último curso com aula pela frente', () => {
    const blocks = [block('c1', TODAY, '19:00', '20:00'), block('c2', '2026-12-24', '09:00', '10:00')]
    expect(nextUp([english, logic, over], sessions, blocks, TODAY)).toMatchObject({
      course: { id: 'c1' },
      lesson: { id: 'b' },
      block: { day: TODAY },
    })
    expect(nextUp([logic, english, over], sessions, blocks.slice(1), TODAY)).toMatchObject({
      course: { id: 'c2' },
      block: { day: '2026-12-24' },
    })
  })

  it('a escolha da pessoa vem primeiro e some quando a aula é feita', () => {
    const pick = { courseId: 'c1', lessonId: 'c' }
    expect(nextUp([logic, english], sessions, [], TODAY, pick)?.lesson?.id).toBe('c')
    const done = { ...logic, lessons: withDone(logic.lessons, 'c', '2026-12-23T20:00:00Z') }
    expect(nextUp([done, english], sessions, [], TODAY, pick)?.lesson?.id).toBe('b')
  })

  it('tudo feito: nada a sugerir', () => {
    expect(nextUp([over], sessions, [], TODAY)).toBeUndefined()
  })
})

describe('vale olhar', () => {
  const c1 = course('c1', [lesson('a', ''), lesson('b', '')], { name: 'Banco de dados' })
  const exam: Exam = { id: 't1', title: 'Prova 1', day: '2027-01-12', courseId: 'c1' }
  const base = {
    courses: [c1],
    sessions: [],
    blocks: [],
    exams: [],
    doubts: [],
    today: TODAY,
    timeZone: TZ,
    now: NOW,
  }

  it('sem nada para decidir, fica vazio', () => {
    expect(insights(base)).toEqual([])
    expect(insights({ ...base, exams: [{ ...exam, day: '2027-03-12' }] })).toEqual([])
  })

  it('prova perto sem bloco, e com blocos que não bastam', () => {
    expect(insights({ ...base, exams: [exam] })[0]).toMatchObject({
      text: 'Nenhum bloco marcado para Banco de dados',
      detail: 'Prova 1 em 20 dias e faltam 2 aulas',
    })
    const one = [block('c1', '2026-12-26', '09:00', '10:00')]
    expect(insights({ ...base, exams: [exam], blocks: one })[0]?.text).toBe(
      'Os blocos marcados não bastam para Banco de dados',
    )
    // Com aulas de 30 minutos, uma hora cobre as duas.
    const sessions = [session('2026-12-20T10:00', 30, { lesson_id: 'z', completed: true })]
    expect(insights({ ...base, exams: [exam], blocks: one, sessions })).toEqual([])
  })

  it('parte do dia só com cinco vezes em cada', () => {
    const days = ['14', '15', '16', '17', '18']
    const morning = days.map((d) => session(`2026-12-${d}T08:00`, 52))
    const night = days.map((d) => session(`2026-12-${d}T23:00`, 34))
    expect(insights({ ...base, sessions: [...morning, ...night] })).toEqual([
      {
        key: 'hour',
        mark: '↑',
        text: 'De manhã você estuda por mais tempo',
        detail: '52 min por vez, contra 34 min à noite',
      },
    ])
    expect(insights({ ...base, sessions: [...morning, ...night.slice(1)] })).toEqual([])
  })

  it('dúvidas abertas', () => {
    const doubt = (id: string, day: string, courseId = 'c1'): Doubt => ({
      id,
      title: 'Dúvida',
      day,
      courseId,
    })
    expect(
      insights({ ...base, doubts: [doubt('1', '2026-12-20'), doubt('2', '2026-12-22')] })[0],
    ).toMatchObject({
      text: '2 dúvidas abertas em Banco de dados',
      detail: 'A última é de ontem',
    })
    expect(insights({ ...base, doubts: [doubt('1', '2026-12-01', 'apagado')] })).toEqual([])
  })
})
