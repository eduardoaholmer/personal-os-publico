import { type Step } from '@/components/ui'
import { daysBetween } from '@/lib/dates'

import { type Studies } from '../hooks'
import { nextExam } from '../insights'
import { dateSoon, days, forecastText, paceText } from '../labels'
import {
  finishedSessions,
  forecast,
  IDLE_DAYS,
  isFinished,
  lastDayOf,
  modulesOf,
  paceOf,
  studiedMs,
} from '../logic'
import { type Course, type Lesson, type StudySession } from '../types'

/** Um traço por aula; a de agora em amarelo. */
export const lessonSteps = (lessons: Lesson[], now?: string): Step[] =>
  lessons.map((lesson) => ({ value: lesson.done_at ? 1 : 0, now: lesson.id === now }))

/** Um traço por módulo, do tamanho dele. Curso sem módulos: um por aula. */
export function courseSteps(course: Course): Step[] {
  const modules = modulesOf(course.lessons)
  if (modules.length < 2) return lessonSteps(course.lessons)
  return modules.map((m) => ({ value: m.done / m.lessons.length, weight: m.lessons.length }))
}

/** Tempo estudado no curso, em todas as vezes. */
export const courseMs = (sessions: StudySession[], courseId: string) =>
  finishedSessions(sessions)
    .filter((s) => s.course_id === courseId)
    .reduce((sum, s) => sum + studiedMs(s, 0), 0)

/** O ritmo e o que vem pela frente, em duas frases curtas. */
export function courseFoot(course: Course, studies: Studies) {
  const { sessions, today, timeZone, exams } = studies
  const exam = nextExam(exams, course.id, today)
  const examText = exam ? `${exam.title} · ${dateSoon(exam.day, today)}` : null
  if (isFinished(course)) return { tone: 'done' as const, pace: 'Concluído', ahead: examText }
  const last = lastDayOf(course, sessions, timeZone)
  const idle = last ? daysBetween(last, today) : 0
  const pace = paceOf(course, today, timeZone)
  const end = forecast(course, pace, today)
  const ahead = examText ?? (end ? forecastText(end, today) : null)
  if (!last) return { tone: 'plain' as const, pace: 'Ainda não começou', ahead }
  if (idle >= IDLE_DAYS) return { tone: 'idle' as const, pace: `Parado há ${days(idle)}`, ahead }
  return { tone: 'plain' as const, pace: pace.lessons ? paceText(pace) : 'Em andamento', ahead }
}
