import { addDays, daysBetween, localDateKey, weekdayOf } from '@/lib/dates'

import { type Block, type Course, type Lesson, type StudySession } from './types'

export const MINUTE = 60_000
/** Acima disto o cronômetro provavelmente ficou ligado sem querer: o app pergunta. */
export const LONG_MS = 180 * MINUTE
/** O ritmo olha as últimas quatro semanas. */
const PACE_DAYS = 28
/** Uma semana sem abrir o curso: "Parado há…". */
export const IDLE_DAYS = 7
/** O ano em quadradinhos: 53 semanas, a última é a de hoje. */
const YEAR_WEEKS = 53

// ---------- Aulas ----------

export type Module = { name: string; lessons: Lesson[]; done: number }

/** Aulas seguidas com o mesmo título de módulo, na ordem do curso. */
export function modulesOf(lessons: Lesson[]): Module[] {
  const out: Module[] = []
  for (const lesson of lessons) {
    let last = out.at(-1)
    if (last?.name !== lesson.module) out.push((last = { name: lesson.module, lessons: [], done: 0 }))
    last.lessons.push(lesson)
    if (lesson.done_at) last.done += 1
  }
  return out
}

export const nextLesson = (course: Course) => course.lessons.find((lesson) => !lesson.done_at)
export const doneCount = (course: Course) => course.lessons.filter((lesson) => lesson.done_at).length
export const isFinished = (course: Course) => course.lessons.length > 0 && !nextLesson(course)

/** O módulo da aula, com a posição dele no curso (1, 2, 3…). */
export function moduleAt(course: Course, lesson: Lesson): { index: number; module: Module } | undefined {
  const modules = modulesOf(course.lessons)
  const index = modules.findIndex((module) => module.lessons.includes(lesson))
  const module = modules[index]
  return module ? { index: index + 1, module } : undefined
}

/** Marca ou desmarca uma aula. Marcar à mão conta no ritmo; "já fiz antes" não. */
export const withDone = (lessons: Lesson[], id: string, at: string | null): Lesson[] =>
  lessons.map((lesson) => {
    if (lesson.id !== id) return lesson
    return { id: lesson.id, module: lesson.module, title: lesson.title, done_at: at }
  })

/** Curso já começado: as aulas antes de `id` entram como feitas, sem contar no ritmo. */
export function startingAt(lessons: Lesson[], id: string, at: string): Lesson[] {
  const start = lessons.findIndex((lesson) => lesson.id === id)
  return lessons.map((lesson, i) => (i < start ? { ...lesson, done_at: at, prior: true } : lesson))
}

// ---------- Tempo ----------

/** Tempo estudado, sem as pausas. Em andamento, conta até `now` (ou até a pausa). */
export function studiedMs(session: StudySession, now: number): number {
  const end = session.finished_at ?? session.paused_at
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(session.started_at) - session.paused_ms)
}

export type TimePatch = Partial<Pick<StudySession, 'paused_at' | 'paused_ms' | 'finished_at'>>

export const pausePatch = (now: number): TimePatch => ({ paused_at: new Date(now).toISOString() })

export function resumePatch(session: StudySession, now: number): TimePatch {
  const stopped = session.paused_at ? Math.max(0, now - Date.parse(session.paused_at)) : 0
  return { paused_at: null, paused_ms: session.paused_ms + stopped }
}

/** Encerrar pausado vale até a pausa. O relógio do aparelho pode estar atrás do início: nunca antes dele. */
export function finishPatch(session: StudySession, now: number): TimePatch {
  const end = session.paused_at ? Date.parse(session.paused_at) : now
  return {
    finished_at: new Date(Math.max(end, Date.parse(session.started_at))).toISOString(),
    ...(session.paused_at ? { paused_at: null } : {}),
  }
}

/** Esqueceu ligado: fica em pausa com o tempo que a pessoa disse. */
export function adjustPatch(session: StudySession, minutes: number, now: number): TimePatch {
  const total = Math.max(0, now - Date.parse(session.started_at))
  return {
    paused_at: new Date(now).toISOString(),
    paused_ms: Math.round(Math.max(0, total - minutes * MINUTE)),
  }
}

export const runningSession = (sessions: StudySession[]) =>
  sessions
    .filter((s) => !s.finished_at && !s.deleted_at)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))[0]

/** Terminadas, da mais recente para a mais antiga. */
export const finishedSessions = (sessions: StudySession[]) =>
  sessions
    .filter((s) => s.finished_at && !s.deleted_at)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))

/** Tempo por dia. O estudo que passa da meia-noite fica no dia em que começou. */
export function msByDay(sessions: StudySession[], timeZone: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const session of finishedSessions(sessions)) {
    const day = localDateKey(new Date(session.started_at), timeZone)
    out.set(day, (out.get(day) ?? 0) + studiedMs(session, 0))
  }
  return out
}

/** Quanto as aulas concluídas deste curso levaram, em média (uma aula pode ter várias vezes). */
export function averageLessonMs(sessions: StudySession[], courseId?: string): number | null {
  const time = new Map<string, number>()
  const completed = new Set<string>()
  for (const session of finishedSessions(sessions)) {
    if (!session.lesson_id || (courseId && session.course_id !== courseId)) continue
    time.set(session.lesson_id, (time.get(session.lesson_id) ?? 0) + studiedMs(session, 0))
    if (session.completed) completed.add(session.lesson_id)
  }
  // Menos de um minuto é marcar a aula pelo cronômetro, não estudar.
  const spent = [...completed].map((id) => time.get(id) ?? 0).filter((ms) => ms >= MINUTE)
  return spent.length ? spent.reduce((a, b) => a + b, 0) / spent.length : null
}

// ---------- Ritmo e previsão ----------

const doneDays = (course: Course, timeZone: string) =>
  course.lessons.flatMap((lesson) =>
    lesson.done_at && !lesson.prior ? [localDateKey(new Date(lesson.done_at), timeZone)] : [],
  )

export type Pace = { lessons: number; weeks: number; perWeek: number }

/** Aulas por semana nas últimas quatro (ou desde que o curso começou, se faz menos tempo). */
export function paceOf(course: Course, today: string, timeZone: string): Pace {
  const days = doneDays(course, timeZone).sort()
  const recent = days.filter((day) => daysBetween(day, today) < PACE_DAYS)
  const first = days[0]
  const age = first ? daysBetween(first, today) + 1 : 0
  const weeks = Math.min(PACE_DAYS / 7, Math.max(1, Math.ceil(age / 7)))
  return { lessons: recent.length, weeks, perWeek: recent.length / weeks }
}

/** O dia em que o curso acaba, mantido o ritmo. Sem ritmo ou sem aulas pela frente, null. */
export function forecast(course: Course, pace: Pace, today: string): string | null {
  const left = course.lessons.length - doneCount(course)
  if (!left || !pace.perWeek) return null
  return addDays(today, Math.ceil((left / pace.perWeek) * 7))
}

/** O último dia em que o curso andou: estudou ou marcou uma aula. */
export function lastDayOf(course: Course, sessions: StudySession[], timeZone: string): string | null {
  const last = finishedSessions(sessions).find((s) => s.course_id === course.id)
  const days = doneDays(course, timeZone)
  if (last) days.push(localDateKey(new Date(last.started_at), timeZone))
  return days.sort().at(-1) ?? null
}

// ---------- Semana ----------

export function weekOf(day: string, weekStart: number): string[] {
  const first = addDays(day, -((weekdayOf(day) - weekStart + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

export type WeekDay = { day: string; studied: number; planned: number }
export type Week = {
  days: WeekDay[]
  studied: number
  /** O que ainda falta dos blocos marcados. */
  ahead: number
  /** Com os blocos marcados, a semana fecha em. */
  closing: number
}

/** Estudado e marcado por dia. O bloco que já passou não entra no que ainda vem. */
export function weekView(days: string[], byDay: Map<string, number>, blocks: Block[], now: number): Week {
  const inWeek = blocks.filter((block) => days.includes(block.day))
  const list = days.map((day) => ({
    day,
    studied: byDay.get(day) ?? 0,
    planned: inWeek
      .filter((block) => block.day === day)
      .reduce((sum, block) => sum + block.endsAt - block.startsAt, 0),
  }))
  const studied = list.reduce((sum, d) => sum + d.studied, 0)
  const ahead = inWeek.reduce((sum, b) => sum + Math.max(0, b.endsAt - Math.max(b.startsAt, now)), 0)
  return { days: list, studied, ahead, closing: studied + ahead }
}

// ---------- O ano ----------

/** Dias seguidos com estudo até hoje (ou até ontem, se hoje ainda não deu). */
export function currentStreak(days: ReadonlySet<string>, today: string): number {
  let day = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(day)) {
    streak += 1
    day = addDays(day, -1)
  }
  return streak
}

export function bestStreak(days: ReadonlySet<string>): number {
  let best = 0
  for (const day of days) {
    if (days.has(addDays(day, -1))) continue
    let end = day
    while (days.has(addDays(end, 1))) end = addDays(end, 1)
    best = Math.max(best, daysBetween(day, end) + 1)
  }
  return best
}

export type Level = 0 | 1 | 2 | 3 | 4
export type YearDay = { day: string; level: Level; state: 'past' | 'today' | 'future' }
export type Year = {
  weeks: YearDay[][]
  /** Dias com estudo e tempo total no período do quadro. */
  days: number
  ms: number
  current: number
  best: number
}

export function levelOf(ms: number): Level {
  if (ms <= 0) return 0
  const minutes = ms / MINUTE
  return minutes < 45 ? 1 : minutes < 70 ? 2 : minutes < 100 ? 3 : 4
}

/** As últimas 53 semanas: o quadro continua cheio em janeiro, em vez de recomeçar vazio. */
export function yearView(byDay: Map<string, number>, today: string, weekStart: number): Year {
  const last = weekOf(today, weekStart)[0] as string
  const weeks = Array.from({ length: YEAR_WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d): YearDay => {
      const day = addDays(last, (w - YEAR_WEEKS + 1) * 7 + d)
      const state = day === today ? 'today' : day > today ? 'future' : 'past'
      return { day, level: state === 'future' ? 0 : levelOf(byDay.get(day) ?? 0), state }
    }),
  )
  const first = weeks[0]?.[0]?.day ?? today
  const inside = [...byDay].filter(([day, ms]) => ms > 0 && day >= first && day <= today)
  const days = new Set([...byDay].filter(([, ms]) => ms > 0).map(([day]) => day))
  return {
    weeks,
    days: inside.length,
    ms: inside.reduce((sum, [, ms]) => sum + ms, 0),
    current: currentStreak(days, today),
    best: bestStreak(new Set(inside.map(([day]) => day))),
  }
}

// ---------- A próxima aula ----------

export type Choice = { courseId: string; lessonId: string }
export type Next = { course: Course; lesson: Lesson | undefined; block: Block | undefined }

/**
 * O que estudar agora, nesta ordem: a aula que a pessoa escolheu; o curso do bloco de hoje;
 * o último curso estudado; o primeiro com aula pela frente (ou ainda sem lista).
 */
export function nextUp(
  courses: Course[],
  sessions: StudySession[],
  blocks: Block[],
  today: string,
  picked?: Choice | null,
): Next | undefined {
  const open = courses.filter((course) => !isFinished(course))
  const byId = new Map(open.map((course) => [course.id, course]))
  const chosen = picked ? byId.get(picked.courseId) : undefined
  const course =
    chosen ??
    blocks.map((block) => (block.day === today ? byId.get(block.courseId) : undefined)).find(Boolean) ??
    finishedSessions(sessions)
      .map((session) => byId.get(session.course_id))
      .find(Boolean) ??
    open.find((c) => c.lessons.length) ??
    open[0]
  if (!course) return undefined
  const lesson = chosen
    ? (chosen.lessons.find((l) => l.id === picked?.lessonId && !l.done_at) ?? nextLesson(chosen))
    : nextLesson(course)
  return { course, lesson, block: blocks.find((block) => block.courseId === course.id) }
}
