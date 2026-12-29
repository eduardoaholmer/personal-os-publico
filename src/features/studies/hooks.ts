import { useIsMutating, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { eventPath, itemsForDay, useCalendarSources } from '@/features/calendar'
import { extractLinks, linkHref, useNoteMutations, useNotes } from '@/features/notes'
import { preferencesOf, useProfile, useTimeZone, useUpdateProfile, useWeekStart } from '@/features/profile'
import { type CourseOption, dueDay, useTasks } from '@/features/tasks'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, localDateKey } from '@/lib/dates'
import { type Notice } from '@/lib/notice'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  type CoursePatch,
  coursesKey,
  fetchCourses,
  fetchStudySessions,
  insertCourse,
  insertSession,
  type NewCourse,
  newCourseRow,
  type NewSession,
  newSessionRow,
  patchCourse,
  patchSession,
  type SessionPatch,
  sessionsKey,
} from './api'
import { type Doubt, type Exam, EXAM_DAYS, insights } from './insights'
import { hours } from './labels'
import {
  adjustPatch,
  finishPatch,
  MINUTE,
  msByDay,
  nextUp,
  pausePatch,
  resumePatch,
  runningSession,
  studiedMs,
  weekOf,
  weekView,
  withDone,
  yearView,
} from './logic'
import { type Block, type Course, type Lesson, type StudySession } from './types'

const NOTHING: never[] = []
/** Etiquetas das anotações que são dúvidas de um curso. */
export const DOUBT_TAG = 'dúvida'
export const SOLVED_TAG = 'dúvida resolvida'

export const useCourses = () => useQuery({ queryKey: coursesKey, queryFn: fetchCourses })
export const useStudySessions = () => useQuery({ queryKey: sessionsKey, queryFn: fetchStudySessions })

/** Os cursos para o campo "Curso" da tarefa e do evento, a busca e os vínculos. */
export function useCourseOptions(): CourseOption[] {
  const { data } = useCourses()
  return useMemo(
    () =>
      (data ?? (NOTHING as Course[]))
        .filter((course) => !course.deleted_at)
        .map((course) => ({
          id: course.id,
          name: course.name,
          workspace_id: course.workspace_id,
          archived: course.archived_at !== null,
        })),
    [data],
  )
}

/** Tudo o que a tela de Estudos e o dashboard mostram, no espaço escolhido. */
export function useStudies() {
  const timeZone = useTimeZone()
  const weekStart = useWeekStart()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const courses = useCourses()
  const sessions = useStudySessions()
  const calendar = useCalendarSources()
  const tasks = useTasks()
  const notes = useNotes()
  const profile = useProfile()
  const { active } = useActiveWorkspaces()
  const { filter } = useWorkspaceFilter()
  const allCourses = courses.data ?? (NOTHING as Course[])
  const allSessions = sessions.data ?? (NOTHING as StudySession[])
  const { sources } = calendar

  const base = useMemo(() => {
    const spaces = new Set(active.map((w) => w.id))
    const here = allCourses.filter((course) => filter === 'all' || course.workspace_id === filter)
    const hereIds = new Set(here.map((course) => course.id))
    const alive = here.filter((course) => !course.deleted_at && spaces.has(course.workspace_id))
    return {
      courses: alive.filter((course) => !course.archived_at),
      archived: alive.filter((course) => course.archived_at),
      sessions: allSessions.filter((session) => hereIds.has(session.course_id)),
      // Só dá para estudar uma coisa por vez: o que está em andamento aparece com qualquer filtro.
      running: runningSession(allSessions),
    }
  }, [active, allCourses, allSessions, filter])

  const blocks = useMemo((): Block[] => {
    const ids = new Set(base.courses.map((course) => course.id))
    const events = sources.events.filter((event) => event.course_id && ids.has(event.course_id))
    if (!events.length) return []
    const only = {
      ...sources,
      events,
      tasks: [],
      milestones: [],
      projects: [],
      google: [],
      inScope: () => true,
    }
    const from = weekOf(today, weekStart)[0] as string
    const out: Block[] = []
    for (let day = from; day <= addDays(today, EXAM_DAYS); day = addDays(day, 1))
      for (const item of itemsForDay(day, only).timed)
        // Um bloco que passa da meia-noite aparece nos dois dias: vale o dia em que começa.
        if (item.kind === 'event' && item.event.course_id && item.occurrence === day)
          out.push({
            key: item.key,
            courseId: item.event.course_id,
            day,
            startsAt: item.startsAt,
            endsAt: item.endsAt,
            path: eventPath(item.event, day),
          })
    return out
  }, [base.courses, sources, today, weekStart])

  const exams = useMemo(
    (): Exam[] =>
      (tasks.data ?? []).flatMap((task) => {
        const day = dueDay(task, timeZone)
        return task.course_id && day && !task.completed_at && !task.deleted_at
          ? [{ id: task.id, title: task.title, day, courseId: task.course_id }]
          : []
      }),
    [tasks.data, timeZone],
  )

  const doubts = useMemo(
    (): Doubt[] =>
      (notes.data ?? []).flatMap((note) => {
        if (note.deleted_at || !note.tags.includes(DOUBT_TAG)) return []
        const link = extractLinks(note.content).find((ref) => ref.type === 'course')
        if (!link) return []
        const day = localDateKey(new Date(note.created_at), timeZone)
        return [{ id: note.id, title: note.title, day, courseId: link.id }]
      }),
    [notes.data, timeZone],
  )

  const view = useMemo(() => {
    const at = now.getTime()
    const byDay = msByDay(base.sessions, timeZone)
    const ahead = blocks.filter((block) => block.endsAt > at).sort((a, b) => a.startsAt - b.startsAt)
    return {
      ahead,
      week: weekView(weekOf(today, weekStart), byDay, blocks, at),
      year: yearView(byDay, today, weekStart),
      insights: insights({
        courses: base.courses,
        sessions: base.sessions,
        blocks: ahead,
        // Sem os eventos não dá para dizer que falta bloco.
        exams: calendar.isError ? [] : exams,
        doubts,
        today,
        timeZone,
        now: at,
      }),
    }
  }, [base, blocks, calendar.isError, doubts, exams, now, timeZone, today, weekStart])

  const goal = preferencesOf(profile.data).study_goal
  return {
    ...base,
    ...view,
    allCourses,
    exams,
    doubts,
    now,
    today,
    timeZone,
    weekStart,
    /** Conta recém-criada: os espaços chegam um instante depois, e todo curso precisa de um. */
    hasSpace: active.length > 0,
    /** Com um espaço escolhido, a meta continua sendo a da semana inteira. */
    filtered: filter !== 'all',
    goalMs: goal ? goal * MINUTE : null,
    isPending: courses.isPending || sessions.isPending || calendar.isPending,
    isError: (courses.isError && !courses.data) || (sessions.isError && !sessions.data),
    refetch: () => {
      void courses.refetch()
      void sessions.refetch()
      calendar.refetch()
    },
  }
}
export type Studies = ReturnType<typeof useStudies>

export function useCourseMutations() {
  const { create, update } = useRows<Course, NewCourse, CoursePatch>({
    key: coursesKey,
    toRow: newCourseRow,
    insert: insertCourse,
    patch: patchCourse,
  })
  const set = (id: string, patch: CoursePatch) => update.mutate({ id, patch })

  /** O tempo estudado continua contando na semana e no ano. */
  function remove(course: Course) {
    set(course.id, { deleted_at: new Date().toISOString() })
    toast({
      message: 'Curso apagado',
      detail: course.name,
      action: { label: 'Desfazer', onClick: () => set(course.id, { deleted_at: null }) },
    })
  }
  function archive(course: Course) {
    set(course.id, { archived_at: new Date().toISOString() })
    toast({
      message: 'Curso arquivado',
      detail: course.name,
      action: { label: 'Desfazer', onClick: () => set(course.id, { archived_at: null }) },
    })
  }
  const mark = (course: Course, lessonId: string, done: boolean) =>
    set(course.id, { lessons: withDone(course.lessons, lessonId, done ? new Date().toISOString() : null) })

  return { create, set, remove, archive, mark }
}

/** O cronômetro. As horas ficam no banco: fechar o app não para a contagem. */
export function useStudyMutations() {
  const { data } = useStudySessions()
  const courses = useCourseMutations()
  const saving = useIsMutating({ mutationKey: sessionsKey }) > 0
  const { create, update } = useRows<StudySession, NewSession, SessionPatch>({
    key: sessionsKey,
    toRow: newSessionRow,
    insert: insertSession,
    patch: patchSession,
  })
  const set = (id: string, patch: SessionPatch) => update.mutate({ id, patch })

  /** Com um estudo aberto, volta para ele em vez de abrir outro. */
  function start(course: Course, lesson: Lesson | undefined) {
    if (runningSession(data ?? [])) return
    create.mutate({
      id: crypto.randomUUID(),
      course_id: course.id,
      lesson_id: lesson?.id ?? null,
      started_at: new Date().toISOString(),
    })
  }
  const pause = (session: StudySession) => set(session.id, pausePatch(Date.now()))
  const resume = (session: StudySession) => set(session.id, resumePatch(session, Date.now()))
  const adjust = (session: StudySession, minutes: number) =>
    set(session.id, adjustPatch(session, minutes, Date.now()))

  /** Conclui a aula e soma o tempo. Devolve o que "Desfazer" e a tela de conclusão precisam. */
  function complete(session: StudySession, course: Course) {
    const now = Date.now()
    const patch: SessionPatch = { ...finishPatch(session, now), completed: true }
    set(session.id, patch)
    const lesson = course.lessons.find((l) => l.id === session.lesson_id)
    if (lesson && !lesson.done_at) courses.mark(course, lesson.id, true)
    return {
      ms: studiedMs({ ...session, ...patch }, now),
      undo: () => {
        set(session.id, { finished_at: null, completed: false, paused_at: session.paused_at })
        if (lesson && !lesson.done_at) courses.set(course.id, { lessons: course.lessons })
      },
    }
  }

  /** "Parar por hoje": guarda só o tempo. Menos de um minuto não vira registro. */
  function stop(session: StudySession) {
    const now = Date.now()
    if (studiedMs(session, now) < MINUTE) {
      set(session.id, { deleted_at: new Date(now).toISOString() })
      toast({ message: 'Estudo descartado', detail: 'Tinha menos de um minuto' })
      return
    }
    const patch = finishPatch(session, now)
    set(session.id, patch)
    toast({
      message: 'Tempo guardado',
      detail: hours(studiedMs({ ...session, ...patch }, now)),
      action: {
        label: 'Desfazer',
        onClick: () => set(session.id, { finished_at: null, paused_at: session.paused_at }),
      },
    })
  }

  function remove(session: StudySession) {
    set(session.id, { deleted_at: new Date().toISOString() })
    toast({
      message: session.finished_at ? 'Estudo apagado' : 'Estudo descartado',
      detail: session.finished_at ? hours(studiedMs(session, 0)) : undefined,
      action: { label: 'Desfazer', onClick: () => set(session.id, { deleted_at: null }) },
    })
  }

  return { saving, start, pause, resume, adjust, complete, stop, remove }
}

/** Uma dúvida vira anotação do espaço do curso, ligada a ele. */
export function useDoubt() {
  const { create } = useNoteMutations()
  return (course: Course, lesson: Lesson | undefined, text: string) => {
    const name = course.name.replace(/[[\]]/g, '')
    create.mutate({
      id: crypto.randomUUID(),
      workspace_id: course.workspace_id,
      title: `Dúvida: ${lesson?.title ?? course.name}`,
      content: `${text.trim()}\n\n[${name}](${linkHref('course', course.id)})`,
      tags: [DOUBT_TAG],
    })
    toast({ message: 'Dúvida guardada nas anotações', detail: course.name, tone: 'success' })
  }
}

export function useStudyGoal() {
  const profile = useUpdateProfile()
  return (minutes: number | null) => profile.mutate({ preferences: { study_goal: minutes } })
}

/** Abre o cronômetro da aula e vai para ele. */
export function useStartStudy() {
  const { start } = useStudyMutations()
  const navigate = useNavigate()
  return (course: Course, lesson: Lesson | undefined) => {
    start(course, lesson)
    void navigate('/estudos/andamento')
  }
}

/** O bastante para o dashboard: a próxima aula (ou a que está aberta), as horas da semana e os avisos. */
export function useStudyOverview() {
  const studies = useStudies()
  const { courses, sessions, ahead, today, running, allCourses, week, goalMs, now, timeZone } = studies
  const { isPending, isError, refetch } = studies
  const next = nextUp(courses, sessions, ahead, today)
  return {
    courses,
    next,
    running,
    runningCourse: running ? allCourses.find((course) => course.id === running.course_id) : undefined,
    week,
    /** Tempo estudado hoje, no espaço escolhido. */
    studiedToday: week.days.find(({ day }) => day === today)?.studied ?? 0,
    goalMs,
    notices: blockNotices(studies),
    now,
    today,
    timeZone,
    isPending,
    isError,
    refetch,
  }
}
export type StudyOverview = ReturnType<typeof useStudyOverview>

/** Dos avisos de Estudos, só a prova sem blocos suficientes pede uma decisão com data. */
function blockNotices({ insights: list, exams, today }: Studies): Notice[] {
  return list.flatMap(({ key, text, detail, action }) => {
    if (action?.does.to !== 'block') return []
    const day = exams.find((exam) => key === `exam:${exam.id}`)?.day ?? today
    const to = `/estudos?bloco=${action.does.courseId}`
    return [{ key, text, detail, day, action: { label: action.label, to } }]
  })
}

/** Tempo estudado em cada dia, no espaço escolhido. */
export function useStudyDays() {
  const courses = useCourses()
  const sessions = useStudySessions()
  const timeZone = useTimeZone()
  const { filter } = useWorkspaceFilter()
  const byDay = useMemo(() => {
    const here = new Set(
      (courses.data ?? []).filter((c) => filter === 'all' || c.workspace_id === filter).map((c) => c.id),
    )
    return msByDay(
      (sessions.data ?? []).filter((session) => here.has(session.course_id)),
      timeZone,
    )
  }, [courses.data, filter, sessions.data, timeZone])
  return {
    byDay,
    isPending: courses.isPending || sessions.isPending,
    isError: (courses.isError && !courses.data) || (sessions.isError && !sessions.data),
    refetch: () => {
      void courses.refetch()
      void sessions.refetch()
    },
  }
}
