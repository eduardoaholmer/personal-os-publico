import { useIsMutating, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { useTimeZone, useWeekStart } from '@/features/profile'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, localDateKey, weekdayOf } from '@/lib/dates'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  fetchOlderSessions,
  fetchSessions,
  fetchWorkouts,
  insertSession,
  insertWorkout,
  type NewSession,
  newSessionRow,
  type NewWorkout,
  newWorkoutRow,
  olderSessionsKey,
  patchSession,
  patchWorkout,
  type SessionPatch,
  sessionsKey,
  type WorkoutPatch,
  workoutsKey,
} from './api'
import {
  doneSince,
  durationLabel,
  finishedSessions,
  finishTime,
  formatNumber,
  kgLabel,
  nextWorkout,
  runningSession,
  volumeOf,
  withLoads,
} from './logic'
import { unlockSound } from './sound'
import { type Exercise, type Workout, type WorkoutSession } from './types'

export const useWorkouts = () => useQuery({ queryKey: workoutsKey, queryFn: fetchWorkouts })
export const useWorkoutSessions = () => useQuery({ queryKey: sessionsKey, queryFn: fetchSessions })

export function useWorkoutMutations() {
  const { create, update } = useRows<Workout, NewWorkout, WorkoutPatch>({
    key: workoutsKey,
    toRow: newWorkoutRow,
    insert: insertWorkout,
    patch: patchWorkout,
  })
  /** Apagar manda para a lixeira; os treinos feitos com a ficha continuam no histórico. */
  function remove(workout: Workout) {
    update.mutate({ id: workout.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Ficha apagada',
      detail: workout.name,
      actions: [
        { label: 'Desfazer', onClick: () => update.mutate({ id: workout.id, patch: { deleted_at: null } }) },
      ],
    })
  }
  return { create, update, remove }
}

export function useSessionMutations() {
  const workouts = useWorkouts()
  const { update: updateWorkout } = useWorkoutMutations()
  const saving = useIsMutating({ mutationKey: sessionsKey }) > 0
  const { create, update } = useRows<WorkoutSession, NewSession, SessionPatch>({
    key: sessionsKey,
    toRow: newSessionRow,
    insert: insertSession,
    patch: patchSession,
  })

  function start(workout: Workout) {
    create.mutate({
      id: crypto.randomUUID(),
      workspace_id: workout.workspace_id,
      workout_id: workout.id,
      name: workout.name,
      plan: workout.exercises,
      started_at: new Date().toISOString(),
    })
  }

  /** Encerra e leva as cargas feitas para a ficha: o próximo treino já abre com elas. */
  function finish(session: WorkoutSession) {
    const finishedAt = finishTime(session, new Date())
    update.mutate({ id: session.id, patch: { finished_at: finishedAt } })
    const workout = workouts.data?.find((w) => w.id === session.workout_id)
    const exercises = workout ? withLoads(workout.exercises, session.entries) : undefined
    const loadsChanged = workout && exercises?.some((e, i) => e.kg !== workout.exercises[i]?.kg)
    if (loadsChanged) updateWorkout.mutate({ id: workout.id, patch: { exercises } })
    const volume = volumeOf(session.entries)
    toast({
      message: loadsChanged
        ? `${session.name} encerrado. A ficha ficou com as novas cargas.`
        : `${session.name} encerrado`,
      detail: [
        durationLabel(Date.parse(finishedAt) - Date.parse(session.started_at)),
        `${session.entries.length} ${session.entries.length === 1 ? 'série' : 'séries'}`,
        volume ? `${formatNumber(volume)} kg` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            update.mutate({ id: session.id, patch: { finished_at: null } })
            if (loadsChanged)
              updateWorkout.mutate({ id: workout.id, patch: { exercises: workout.exercises } })
          },
        },
      ],
    })
  }

  function remove(session: WorkoutSession) {
    update.mutate({ id: session.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: session.finished_at ? 'Treino apagado' : 'Treino descartado',
      detail: session.name,
      actions: [
        { label: 'Desfazer', onClick: () => update.mutate({ id: session.id, patch: { deleted_at: null } }) },
      ],
    })
  }

  return { saving, update, start, finish, remove }
}

/** Sobe a carga de um exercício na ficha. Só acontece quando a pessoa toca. */
export function useRaiseLoad() {
  const { update } = useWorkoutMutations()
  return (workout: Workout, exercise: Exercise, kg: number) => {
    const exercises = workout.exercises.map((e) => (e.id === exercise.id ? { ...e, kg } : e))
    update.mutate({ id: workout.id, patch: { exercises } })
    toast({
      message: `${exercise.name} em ${kgLabel(kg)}`,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => update.mutate({ id: workout.id, patch: { exercises: workout.exercises } }),
        },
      ],
    })
  }
}

/** Começa a ficha e abre o treino em andamento. */
export function useStartWorkout() {
  const navigate = useNavigate()
  const { start } = useSessionMutations()
  return (workout: Workout) => {
    unlockSound()
    start(workout)
    void navigate('/treinos/andamento')
  }
}

/** O dia de cada treino terminado, em qualquer espaço: hábitos e metas contam daqui. */
export function useWorkoutDays() {
  const timeZone = useTimeZone()
  const sessions = useWorkoutSessions()
  const older = useQuery({ queryKey: olderSessionsKey, queryFn: fetchOlderSessions, staleTime: 3_600_000 })
  const data = useMemo(() => {
    const recent = finishedSessions((sessions.data ?? []).filter((s) => !s.deleted_at))
    const ids = new Set(recent.map((s) => s.id))
    return [...recent, ...(older.data ?? []).filter((s) => !ids.has(s.id))].map((s) =>
      localDateKey(new Date(s.started_at), timeZone),
    )
  }, [older.data, sessions.data, timeZone])
  return {
    data,
    isPending: sessions.isPending || older.isPending,
    isError: (sessions.isError && !sessions.data) || (older.isError && !older.data),
    refetch: () => {
      void sessions.refetch()
      void older.refetch()
    },
  }
}

/** O que a tela de treinos e o dashboard mostram, no espaço escolhido. */
export function useWorkoutOverview() {
  const timeZone = useTimeZone()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const workouts = useWorkouts()
  const sessions = useWorkoutSessions()
  const { active } = useActiveWorkspaces()
  const { matches } = useWorkspaceFilter()
  const weekStart = useWeekStart()

  const view = useMemo(() => {
    const ids = new Set(active.map((w) => w.id))
    const inScope = (row: { workspace_id: string; deleted_at: string | null }) =>
      !row.deleted_at && ids.has(row.workspace_id) && matches(row.workspace_id)
    const list = (workouts.data ?? []).filter(inScope)
    const all = (sessions.data ?? []).filter(inScope)
    const firstDay = addDays(today, -((weekdayOf(today) - weekStart + 7) % 7))
    return {
      workouts: list,
      sessions: all,
      history: finishedSessions(all),
      next: nextWorkout(list, all),
      // Um treino em andamento aparece com qualquer filtro: só dá para fazer um por vez.
      running: runningSession((sessions.data ?? []).filter((s) => !s.deleted_at)),
      firstDay,
      doneThisWeek: doneSince(all, firstDay, timeZone),
      // O treino em andamento compara com tudo o que já foi feito, em qualquer espaço.
      everything: finishedSessions((sessions.data ?? []).filter((s) => !s.deleted_at)),
    }
  }, [active, matches, sessions.data, timeZone, today, weekStart, workouts.data])

  return {
    ...view,
    now,
    today,
    timeZone,
    isPending: workouts.isPending || sessions.isPending,
    isError: (workouts.isError && !workouts.data) || (sessions.isError && !sessions.data),
    refetch: () => {
      void workouts.refetch()
      void sessions.refetch()
    },
  }
}

export type WorkoutOverview = ReturnType<typeof useWorkoutOverview>
