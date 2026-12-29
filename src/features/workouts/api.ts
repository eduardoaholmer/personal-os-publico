import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Workout, type WorkoutSession } from './types'

export const workoutsKey = ['workouts'] as const
export const sessionsKey = ['workout_sessions'] as const

/** O histórico de cargas mostra o último ano. */
const PAST_DAYS = 365

export async function fetchWorkouts(): Promise<Workout[]> {
  const { data, error } = await getSupabase().from('workouts').select('*').is('deleted_at', null)
  if (error) throw error
  const rows = await overlay('workouts', data as unknown as Workout[], (payload) =>
    newWorkoutRow(payload as NewWorkout),
  )
  return rows.filter((w) => !w.deleted_at).sort((a, b) => a.position - b.position)
}

export async function fetchSessions(): Promise<WorkoutSession[]> {
  const since = new Date(Date.now() - PAST_DAYS * 86_400_000).toISOString()
  const { data, error } = await getSupabase()
    .from('workout_sessions')
    .select('*')
    .is('deleted_at', null)
    .gte('started_at', since)
  if (error) throw error
  const rows = await overlay('workout_sessions', data as unknown as WorkoutSession[], (payload) =>
    newSessionRow(payload as NewSession),
  )
  return rows.filter((s) => !s.deleted_at)
}

/** Dia dos treinos mais antigos que o histórico: as metas e a sequência contam todos. */
export const olderSessionsKey = [...sessionsKey, 'older'] as const
export type OlderSession = Pick<WorkoutSession, 'id' | 'started_at'>
export async function fetchOlderSessions(): Promise<OlderSession[]> {
  const until = new Date(Date.now() - PAST_DAYS * 86_400_000).toISOString()
  return fetchAll((from, to) =>
    getSupabase()
      .from('workout_sessions')
      .select('id, started_at')
      .is('deleted_at', null)
      .not('finished_at', 'is', null)
      .lt('started_at', until)
      .order('id')
      .range(from, to),
  )
}

export type WorkoutFields = Pick<Workout, 'workspace_id' | 'name' | 'focus' | 'exercises'>
export type NewWorkout = WorkoutFields & Pick<Workout, 'id' | 'position'>
export type WorkoutPatch = Partial<WorkoutFields & Pick<Workout, 'position' | 'deleted_at'>>

export type NewSession = Pick<
  WorkoutSession,
  'id' | 'workspace_id' | 'workout_id' | 'name' | 'plan' | 'started_at'
>
export type SessionPatch = Partial<Pick<WorkoutSession, 'entries' | 'notes' | 'finished_at' | 'deleted_at'>>

const stamps = () => {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now }
}

/** Os registros completos como o banco os criaria. Servem à tela otimista. */
export const newWorkoutRow = (workout: NewWorkout): Workout => ({ ...stamps(), ...workout })
export const newSessionRow = (session: NewSession): WorkoutSession => ({
  ...stamps(),
  entries: [],
  notes: '',
  finished_at: null,
  ...session,
})

export const insertWorkout = (workout: NewWorkout) => queueInsert('workouts', workout)
export const patchWorkout = (id: string, patch: WorkoutPatch) => queueUpdate('workouts', id, patch)
export const insertSession = (session: NewSession) => queueInsert('workout_sessions', session)
export const patchSession = (id: string, patch: SessionPatch) => queueUpdate('workout_sessions', id, patch)
