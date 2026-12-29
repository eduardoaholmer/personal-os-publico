import { type Tables } from '@/lib/database.types'

/** Dias inclusivos (YYYY-MM-DD); `to` nulo = pausado agora. */
export type Pause = { from: string; to: string | null }

export type Habit = Omit<Tables<'habits'>, 'pauses' | 'source'> & {
  pauses: Pause[]
  /** manual: a pessoa marca; workouts: o dia conta quando um treino termina. */
  source: 'manual' | 'workouts'
}
export type HabitLog = Tables<'habit_logs'>
export type Goal = Omit<Tables<'goals'>, 'source'> & { source: 'habit' | 'workouts' | 'project' }
