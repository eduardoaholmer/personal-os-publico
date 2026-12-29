import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { toast } from '@/components/ui'
import { useTimeZone, useWeekStart } from '@/features/profile'
import { useTasks } from '@/features/tasks'
import { useWorkoutDays } from '@/features/workouts'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { localDateKey } from '@/lib/dates'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  fetchGoals,
  fetchHabitLogs,
  fetchHabits,
  type GoalPatch,
  goalsKey,
  habitLogsKey,
  type HabitPatch,
  habitsKey,
  insertGoal,
  insertHabit,
  insertLog,
  type LogPatch,
  type NewGoal,
  newGoalRow,
  type NewHabit,
  newHabitRow,
  type NewLog,
  newLogRow,
  patchGoal,
  patchHabit,
  patchLog,
} from './api'
import { asksOn, canMark, daysByHabit, goalCount, pauseFrom, resumeOn } from './logic'
import { type Goal, type Habit, type HabitLog } from './types'

export const useHabits = () => useQuery({ queryKey: habitsKey, queryFn: fetchHabits })
const useHabitLogs = () => useQuery({ queryKey: habitLogsKey, queryFn: fetchHabitLogs })
const useGoals = () => useQuery({ queryKey: goalsKey, queryFn: fetchGoals })

/** Um hábito com os dias feitos, venham da mão ou dos treinos. */
export type HabitView = Habit & { done: ReadonlySet<string> }

const NO_DAYS: ReadonlySet<string> = new Set()

/** Hábitos do espaço escolhido, prontos para a tela e para o dashboard. */
export function useHabitOverview() {
  const timeZone = useTimeZone()
  const weekStart = useWeekStart()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const habits = useHabits()
  const logs = useHabitLogs()
  const workouts = useWorkoutDays()
  const { active } = useActiveWorkspaces()
  const { matches } = useWorkspaceFilter()

  const marked = useMemo(() => daysByHabit(logs.data ?? []), [logs.data])
  const workoutDays = useMemo(() => new Set(workouts.data), [workouts.data])
  const list = useMemo(() => {
    const ids = new Set(active.map((w) => w.id))
    return (habits.data ?? [])
      .filter((h) => !h.deleted_at && ids.has(h.workspace_id) && matches(h.workspace_id))
      .map((h): HabitView => ({
        ...h,
        done: h.source === 'workouts' ? workoutDays : (marked.get(h.id) ?? NO_DAYS),
      }))
  }, [active, habits.data, marked, matches, workoutDays])

  const asked = list.filter((h) => asksOn(h, today, today, weekStart))
  return {
    habits: list,
    /** Os que contam hoje, feitos ou por fazer. */
    asked,
    doneToday: asked.filter((h) => h.done.has(today)).length,
    marked,
    workoutDays,
    today,
    now,
    timeZone,
    weekStart,
    isPending: habits.isPending || logs.isPending || workouts.isPending,
    isError: (habits.isError && !habits.data) || (logs.isError && !logs.data) || workouts.isError,
    refetch: () => {
      void habits.refetch()
      void logs.refetch()
      workouts.refetch()
    },
  }
}
export type HabitOverview = ReturnType<typeof useHabitOverview>

export function useHabitMutations(today: string) {
  const { create, update } = useRows<Habit, NewHabit, HabitPatch>({
    key: habitsKey,
    toRow: newHabitRow,
    insert: insertHabit,
    patch: patchHabit,
  })

  function setPaused(habit: HabitView, paused: boolean) {
    const { pauses: before } = habit
    const pauses = paused ? pauseFrom(habit, today) : resumeOn(before, today)
    update.mutate({ id: habit.id, patch: { pauses } })
    toast({
      message: !paused ? 'Hábito retomado' : habit.done.has(today) ? 'Pausa a partir de amanhã' : 'Em pausa',
      detail: habit.name,
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: habit.id, patch: { pauses: before } }),
      },
    })
  }

  /** Apagar manda para a lixeira; os dias feitos continuam contando nas metas. */
  function remove(habit: Habit) {
    update.mutate({ id: habit.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Hábito apagado',
      detail: habit.name,
      actions: [
        { label: 'Desfazer', onClick: () => update.mutate({ id: habit.id, patch: { deleted_at: null } }) },
      ],
    })
  }
  return { create, update, setPaused, remove }
}

/** Marca ou desmarca um dia. Sem dizer qual dos dois, troca o que está na tela. */
export function useHabitMarks() {
  const client = useQueryClient()
  const { create, update } = useRows<HabitLog, NewLog & { label: string }, LogPatch & { label?: string }>({
    key: habitLogsKey,
    toRow: ({ id, habit_id, day }) => newLogRow({ id, habit_id, day }),
    insert: insertLog,
    patch: patchLog,
  })
  return (habit: HabitView, day: string, today: string, on = !habit.done.has(day)) => {
    if (habit.source !== 'manual' || !canMark(day, today)) return
    // Lido na hora: o "Desfazer" do aviso é de antes de o registro existir.
    const own = (client.getQueryData<HabitLog[]>(habitLogsKey) ?? []).filter(
      (l) => l.habit_id === habit.id && l.day === day && !l.deleted_at,
    )
    if (on) {
      if (!own.length) create.mutate({ id: crypto.randomUUID(), habit_id: habit.id, day, label: habit.name })
      return
    }
    // Dois aparelhos podem ter marcado o mesmo dia: desfazer tira todos.
    const deleted_at = new Date().toISOString()
    for (const log of own) update.mutate({ id: log.id, patch: { deleted_at, label: habit.name } })
  }
}

/** As metas do espaço escolhido com o quanto já foi feito. */
export function useGoalOverview({ habits, marked, workoutDays, timeZone }: HabitOverview) {
  const goals = useGoals()
  const allHabits = useHabits()
  const workouts = useWorkoutDays()
  const tasks = useTasks()
  const { active } = useActiveWorkspaces()
  const { matches } = useWorkspaceFilter()

  const list = useMemo(() => {
    const ids = new Set(active.map((w) => w.id))
    const fromWorkouts = new Set(
      (allHabits.data ?? []).filter((h) => h.source === 'workouts').map((h) => h.id),
    )
    const facts = {
      habitDays: (id: string) => (fromWorkouts.has(id) ? workoutDays : (marked.get(id) ?? NO_DAYS)),
      workoutDays: workouts.data,
      tasks: tasks.data ?? [],
      timeZone,
    }
    return (goals.data ?? [])
      .filter((g) => !g.deleted_at && ids.has(g.workspace_id) && matches(g.workspace_id))
      .map((goal) => ({ ...goal, count: goalCount(goal, facts) }))
  }, [active, allHabits.data, goals.data, marked, matches, tasks.data, timeZone, workoutDays, workouts.data])

  return {
    goals: list,
    habits,
    isPending: goals.isPending || tasks.isPending,
    isError: (goals.isError && !goals.data) || (tasks.isError && !tasks.data),
    refetch: () => {
      void goals.refetch()
      void tasks.refetch()
    },
  }
}
export type GoalView = Goal & { count: number }

export function useGoalMutations() {
  const { create, update } = useRows<Goal, NewGoal, GoalPatch>({
    key: goalsKey,
    toRow: newGoalRow,
    insert: insertGoal,
    patch: patchGoal,
  })
  function remove(goal: Goal) {
    update.mutate({ id: goal.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Meta apagada',
      detail: goal.name,
      actions: [
        { label: 'Desfazer', onClick: () => update.mutate({ id: goal.id, patch: { deleted_at: null } }) },
      ],
    })
  }
  return { create, update, remove }
}
