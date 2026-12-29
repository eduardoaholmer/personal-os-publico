import { useMemo } from 'react'

import { itemsForDay, unscheduledTasks, useCalendarSources } from '@/features/calendar'
import { askedOn, askedWeek, useHabitOverview } from '@/features/habits'
import { noteLine, useNotes } from '@/features/notes'
import { type Project, useRepos, workByDay } from '@/features/projects'
import { useWeekStart } from '@/features/profile'
import { useStudyDays } from '@/features/studies'
import { type Task, useDoneSince } from '@/features/tasks'
import { useWorkoutOverview } from '@/features/workouts'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, zonedToUtc } from '@/lib/dates'

import {
  byDay,
  chosenWeek,
  comingOf,
  isWeekNote,
  latePending,
  meetingsOf,
  type Names,
  noteTitle,
  type PastDay,
  pendingOf,
  pendingTask,
  plannedWeek,
  weekFrom,
  weeksBetween,
  WEEKS_BACK,
  WEEKS_SHOWN,
} from './logic'
import { readNumbers, totalsOf } from './numbers'

/**
 * As duas semanas montadas com os registros dos outros módulos: nada é copiado nem guardado aqui.
 * `asked` é a semana pedida no endereço.
 */
export function useReview(asked: string | null) {
  const weekStart = useWeekStart()
  const workouts = useWorkoutOverview()
  const habits = useHabitOverview()
  const study = useStudyDays()
  const notes = useNotes()
  const { data: repos } = useRepos()
  const spaces = useActiveWorkspaces()
  const { active } = spaces
  const { filter, workspace } = useWorkspaceFilter()
  const { today, timeZone, now } = workouts

  const current = chosenWeek('esta', today, weekStart)
  const reviewed = chosenWeek(asked, today, weekStart)
  const planned = plannedWeek(reviewed, today, weekStart)
  const back = weeksBetween(reviewed, current)

  // O Google responde até dois meses por vez: os dias em volta de hoje ficam sempre no mesmo pedido, e as
  // semanas das barras vêm em outro.
  const { near, before } = useMemo(() => {
    const at = (day: string) => zonedToUtc(day, '00:00', timeZone).toISOString()
    return {
      near: { from: at(addDays(current, -7)), to: at(addDays(current, 14)) },
      before: { from: at(addDays(reviewed, -7 * (WEEKS_SHOWN - 1))), to: at(addDays(reviewed, 7)) },
    }
  }, [current, reviewed, timeZone])
  const calendar = useCalendarSources(near, before)
  const { sources } = calendar
  const history = useDoneSince(addDays(current, -7 * (WEEKS_BACK + WEEKS_SHOWN - 1)), timeZone)

  /** Os registros por dia, de uma vez só para todas as semanas. */
  const records = useMemo(() => {
    const { inScope } = sources
    // A lista de tarefas manda: o que mudou agora aparece nela primeiro.
    const known = new Map<string, Task>([...(history.data ?? []), ...sources.tasks].map((t) => [t.id, t]))
    const tasks = [...known.values()].filter((t) => !t.deleted_at && inScope(t.workspace_id))
    const projects = new Map<string, Project>(
      sources.projects.filter((p) => !p.deleted_at && inScope(p.workspace_id)).map((p) => [p.id, p]),
    )
    const names: Names = { projects, spaces: new Map(active.map((w) => [w.id, w.name])) }
    const milestones = sources.milestones.filter((m) => !m.deleted_at && projects.has(m.project_id))
    const written = (notes.data ?? []).filter(
      (n) => !n.deleted_at && !isWeekNote(n.title) && inScope(n.workspace_id),
    )
    const code = (repos ?? []).flatMap((repo) => {
      const project = projects.get(repo.project_id)
      return project ? [{ project: project.name, days: workByDay(repo, timeZone) }] : []
    })
    return {
      tasks,
      milestones,
      names,
      code,
      done: byDay(
        tasks.filter((t) => !t.parent_id),
        (t) => t.completed_at,
        timeZone,
      ),
      reached: byDay(milestones, (m) => m.completed_at, timeZone),
      trained: byDay(workouts.history, (s) => s.started_at, timeZone),
      written: byDay(written, (n) => n.created_at, timeZone),
    }
  }, [active, history.data, notes.data, repos, sources, timeZone, workouts.history])

  const waiting = useMemo(() => {
    const { tasks, milestones, names } = records
    return {
      late: latePending(tasks, milestones, names, now, timeZone),
      // A que espera há mais tempo primeiro.
      undated: unscheduledTasks(sources.tasks, sources.inScope)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((task) => pendingTask(task, names, timeZone)),
    }
  }, [now, records, sources, timeZone])

  const pastDays = useMemo(() => {
    const at = now.getTime()
    return (first: string): PastDay[] =>
      weekFrom(first).map((day) => ({
        day,
        tasks: records.done.get(day) ?? [],
        milestones: records.reached.get(day) ?? [],
        workouts: records.trained.get(day) ?? [],
        study: study.byDay.get(day) ?? 0,
        meetings: meetingsOf(itemsForDay(day, sources), today, at),
        notes: records.written.get(day)?.length ?? 0,
        late: waiting.late.filter((item) => item.due === day),
        code: records.code.flatMap(({ project, days }) => {
          const work = days.get(day)
          return work ? [{ project, ...work }] : []
        }),
      }))
  }, [now, records, sources, study.byDay, today, waiting.late])

  const past = useMemo(() => pastDays(reviewed), [pastDays, reviewed])
  const coming = useMemo(
    () =>
      weekFrom(planned).map((day) => {
        const items = pendingOf(itemsForDay(day, sources), now.getTime())
        return { day, over: day < today, items, list: comingOf(items, timeZone) }
      }),
    [now, planned, sources, timeZone, today],
  )

  const numbers = useMemo(() => {
    const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => addDays(reviewed, -7 * (WEEKS_SHOWN - 1 - i)))
    return {
      weeks,
      ...readNumbers(
        weeks.map((first) => totalsOf(pastDays(first), askedWeek(habits.habits, weekFrom(first)).done)),
        {
          habitsAsked: askedWeek(habits.habits, weekFrom(reviewed)).total,
          running: today < addDays(reviewed, 6),
        },
      ),
    }
  }, [habits.habits, pastDays, reviewed, today])

  // Uma nota por semana, em qualquer espaço: mudar o filtro não faz nascer a segunda.
  const lines = useMemo(() => {
    const inUse = new Set(active.map((w) => w.id))
    const list = (notes.data ?? [])
      .filter((n) => !n.deleted_at && isWeekNote(n.title) && inUse.has(n.workspace_id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    const byTitle = new Map(list.map((n) => [n.title, n]))
    const weeks = Array.from({ length: WEEKS_BACK + 1 }, (_, i) => addDays(current, -7 * i))
    return {
      note: byTitle.get(noteTitle(reviewed)),
      others: weeks.flatMap((week) => {
        const text = noteLine(byTitle.get(noteTitle(week))?.content ?? '').text
        return text && week !== reviewed ? [{ week, text }] : []
      }),
    }
  }, [active, current, notes.data, reviewed])

  const parts = [workouts, habits, study]
  const stuck = history.isPending && history.fetchStatus === 'paused'
  const counted = {
    isPending: parts.some((part) => part.isPending) || notes.isPending || history.isPending,
    isError:
      parts.some((part) => part.isError) ||
      (notes.isError && !notes.data) ||
      (history.isError && !history.data),
    refetch: () => {
      for (const part of parts) part.refetch()
      void notes.refetch()
      void history.refetch()
    },
  }
  const nothing =
    !numbers.metrics.length &&
    !waiting.late.length &&
    !waiting.undated.length &&
    !coming.some((day) => day.list.length)

  return {
    today,
    now,
    timeZone,
    weekStart,
    reviewed,
    planned,
    back,
    past,
    coming,
    waiting,
    names: records.names,
    numbers,
    lines,
    /** Nada feito, nada atrasado e nada marcado. */
    empty: nothing && !counted.isPending && !counted.isError,
    space: workspace,
    /** Onde nasce a nota da semana. */
    homeSpace: filter === 'all' ? active[0]?.id : filter,
    openTasksOf: (milestoneId: string) =>
      records.tasks.filter((t) => t.milestone_id === milestoneId && !t.parent_id && !t.completed_at).length,
    habitsOn: (day: string) => askedOn(habits.habits, day, today, weekStart),
    calendar,
    history: {
      /** Só as semanas mais antigas dependem do histórico: a lista de tarefas guarda as duas últimas. */
      needed: back > 1,
      isPending: history.isPending,
      stuck,
      isError: history.isError && !history.data,
      refetch: () => void history.refetch(),
    },
    notes: {
      isPending: notes.isPending,
      isError: notes.isError && !notes.data,
      refetch: () => void notes.refetch(),
    },
    counted,
    // Sem nada das tarefas e da agenda, espera os outros módulos antes de dizer que está em branco.
    isPending:
      calendar.isPending || spaces.isPending || (nothing && counted.isPending && !counted.isError && !stuck),
    isError: calendar.isError || (spaces.isError && !spaces.data),
    refetch: () => {
      calendar.refetch()
      void spaces.refetch()
    },
  }
}

export type Review = ReturnType<typeof useReview>
export type ComingDay = Review['coming'][number]
