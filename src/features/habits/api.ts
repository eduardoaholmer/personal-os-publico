import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Goal, type Habit, type HabitLog } from './types'

export const habitsKey = ['habits'] as const
export const habitLogsKey = ['habit_logs'] as const
export const goalsKey = ['goals'] as const

type Row = { deleted_at: string | null; created_at: string }
const alive = <T extends Row>(rows: T[]) => rows.filter((row) => !row.deleted_at)
const oldestFirst = (a: Row, b: Row) => a.created_at.localeCompare(b.created_at)

export async function fetchHabits(): Promise<Habit[]> {
  const { data, error } = await getSupabase().from('habits').select('*').is('deleted_at', null)
  if (error) throw error
  const rows = await overlay('habits', data as unknown as Habit[], (p) => newHabitRow(p as NewHabit))
  return alive(rows).sort(oldestFirst)
}

/** Todos os registros: a melhor sequência e as metas olham a história inteira. */
export async function fetchHabitLogs(): Promise<HabitLog[]> {
  const data = await fetchAll<HabitLog>((from, to) =>
    getSupabase()
      .from('habit_logs')
      .select('*')
      .is('deleted_at', null)
      .order('day', { ascending: false })
      .order('id')
      .range(from, to),
  )
  return alive(await overlay('habit_logs', data, (p) => newLogRow(p as NewLog)))
}

export async function fetchGoals(): Promise<Goal[]> {
  const { data, error } = await getSupabase().from('goals').select('*').is('deleted_at', null)
  if (error) throw error
  const rows = await overlay('goals', data as unknown as Goal[], (p) => newGoalRow(p as NewGoal))
  return alive(rows).sort(oldestFirst)
}

export type HabitFields = Pick<Habit, 'workspace_id' | 'name' | 'frequency' | 'source' | 'remind_at'>
export type NewHabit = HabitFields & Pick<Habit, 'id' | 'starts_on'>
export type HabitPatch = Partial<HabitFields & Pick<Habit, 'pauses' | 'deleted_at'>>

export type NewLog = Pick<HabitLog, 'id' | 'habit_id' | 'day'>
export type LogPatch = Partial<Pick<HabitLog, 'deleted_at'>>

export type GoalFields = Pick<Goal, 'name' | 'target' | 'starts_on' | 'ends_on'>
export type NewGoal = GoalFields & Pick<Goal, 'id' | 'workspace_id' | 'source' | 'habit_id' | 'project_id'>
export type GoalPatch = Partial<GoalFields & Pick<Goal, 'deleted_at'>>

const stamps = () => {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now }
}

/** Os registros completos como o banco os criaria. Servem à tela otimista. */
export const newHabitRow = (habit: NewHabit): Habit => ({ ...stamps(), pauses: [], ...habit })
export const newLogRow = (log: NewLog): HabitLog => ({ ...stamps(), ...log })
export const newGoalRow = (goal: NewGoal): Goal => ({ ...stamps(), ...goal })

export const insertHabit = (habit: NewHabit) => queueInsert('habits', habit)
export const patchHabit = (id: string, patch: HabitPatch) => queueUpdate('habits', id, patch)
export const insertLog = ({ label, ...log }: NewLog & { label: string }) =>
  queueInsert('habit_logs', log, label)
export const patchLog = (id: string, { label, ...patch }: LogPatch & { label?: string }) =>
  queueUpdate('habit_logs', id, patch, label)
export const insertGoal = (goal: NewGoal) => queueInsert('goals', goal)
export const patchGoal = (id: string, patch: GoalPatch) => queueUpdate('goals', id, patch)
