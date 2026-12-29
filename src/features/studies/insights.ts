import { addDays, daysBetween, localParts } from '@/lib/dates'

import { days as daysLabel, hours, inDays, lessonsOf, pastDay } from './labels'
import { averageLessonMs, doneCount, finishedSessions, MINUTE, studiedMs } from './logic'
import { type Block, type Course, type StudySession } from './types'

/** Prova ou entrega: uma tarefa aberta, com prazo, ligada ao curso. */
export type Exam = { id: string; title: string; day: string; courseId: string }
/** Dúvida aberta: uma anotação com a etiqueta "dúvida" que cita o curso. */
export type Doubt = { id: string; title: string; day: string; courseId: string }

export type InsightAction = { to: 'block'; courseId: string } | { to: 'doubts'; courseId: string | null }
export type Insight = {
  key: string
  mark: '!' | '↑' | '?'
  text: string
  detail: string
  action?: { label: string; does: InsightAction }
}

/** Até onde olhar as provas. Os blocos precisam cobrir os mesmos dias. */
export const EXAM_DAYS = 30
const HABIT_DAYS = 90
const HABIT_TIMES = 5
const HABIT_GAP = 10 * MINUTE

type Context = {
  courses: Course[]
  sessions: StudySession[]
  /** Os que ainda vêm, em ordem. */
  blocks: Block[]
  exams: Exam[]
  doubts: Doubt[]
  today: string
  timeZone: string
  now: number
}

/** "Vale olhar": só o que pede uma decisão ou ensina algo com dado suficiente. */
export function insights(context: Context): Insight[] {
  return [...examInsights(context), ...hourInsight(context), ...doubtInsight(context)]
}

/** A prova mais próxima de cada curso, quando os blocos até lá não cobrem as aulas que faltam. */
function examInsights({ courses, sessions, blocks, exams, today, now }: Context): Insight[] {
  const list: Insight[] = []
  for (const course of courses) {
    const exam = nextExam(exams, course.id, today)
    const left = course.lessons.length - doneCount(course)
    if (!exam || !left || daysBetween(today, exam.day) > EXAM_DAYS) continue
    const ahead = blocks.filter((block) => block.courseId === course.id && block.day <= exam.day)
    const time = ahead.reduce((sum, block) => sum + block.endsAt - Math.max(block.startsAt, now), 0)
    const average = averageLessonMs(sessions, course.id) ?? averageLessonMs(sessions)
    // Sem nenhuma aula cronometrada ainda, conta um bloco por aula.
    if (average ? time >= left * average : ahead.length >= left) continue
    list.push({
      key: `exam:${exam.id}`,
      mark: '!',
      text: ahead.length
        ? `Os blocos marcados não bastam para ${course.name}`
        : `Nenhum bloco marcado para ${course.name}`,
      detail: `${exam.title} ${inDays(exam.day, today)} e ${left === 1 ? 'falta' : 'faltam'} ${lessonsOf(left)}`,
      action: { label: 'Marcar', does: { to: 'block', courseId: course.id } },
    })
  }
  return list
}

export function nextExam(exams: Exam[], courseId: string, today: string): Exam | undefined {
  return exams
    .filter((exam) => exam.courseId === courseId && exam.day >= today)
    .sort((a, b) => a.day.localeCompare(b.day))[0]
}

const PERIODS = [
  { from: 5, to: 12, start: 'De manhã', against: 'de manhã' },
  { from: 12, to: 18, start: 'À tarde', against: 'à tarde' },
  { from: 18, to: 29, start: 'À noite', against: 'à noite' },
]

/** Em que parte do dia o estudo dura mais. Precisa de cinco vezes em cada uma para afirmar. */
function hourInsight({ sessions, today, timeZone }: Context): Insight[] {
  const since = addDays(today, -HABIT_DAYS)
  const times = PERIODS.map((): number[] => [])
  for (const session of finishedSessions(sessions)) {
    const ms = studiedMs(session, 0)
    if (ms < MINUTE || session.started_at.slice(0, 10) < since) continue
    const { hour } = localParts(new Date(session.started_at), timeZone)
    const at = PERIODS.findIndex((p) => (hour >= p.from && hour < p.to) || hour + 24 < p.to)
    times[at]?.push(ms)
  }
  const known = PERIODS.flatMap((period, i) => {
    const list = times[i] ?? []
    return list.length < HABIT_TIMES
      ? []
      : [{ period, average: list.reduce((a, b) => a + b, 0) / list.length }]
  }).sort((a, b) => b.average - a.average)
  const [best, worst] = [known[0], known.at(-1)]
  if (!best || !worst || best.average - worst.average < HABIT_GAP) return []
  return [
    {
      key: 'hour',
      mark: '↑',
      text: `${best.period.start} você estuda por mais tempo`,
      detail: `${hours(best.average)} por vez, contra ${hours(worst.average)} ${worst.period.against}`,
    },
  ]
}

function doubtInsight({ courses, doubts, today }: Context): Insight[] {
  const names = new Map(courses.map((course) => [course.id, course.name]))
  const open = doubts.filter((doubt) => names.has(doubt.courseId))
  if (!open.length) return []
  const about = [...new Set(open.map((doubt) => doubt.courseId))]
  const last = open
    .map((doubt) => doubt.day)
    .sort()
    .at(-1) as string
  const one = about.length === 1 ? (about[0] as string) : null
  const where = one ? names.get(one) : `${about.length} cursos`
  const old = daysBetween(last, today)
  return [
    {
      key: 'doubts',
      mark: '?',
      text: open.length === 1 ? `1 dúvida aberta em ${where}` : `${open.length} dúvidas abertas em ${where}`,
      detail:
        old < 7
          ? `${open.length === 1 ? 'É' : 'A última é'} de ${pastDay(last, today)}`
          : `A mais nova tem ${daysLabel(old)}`,
      action: { label: 'Ver', does: { to: 'doubts', courseId: one } },
    },
  ]
}
