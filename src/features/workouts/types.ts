import { type Tables } from '@/lib/database.types'

/** Exercício de uma ficha. `rest` em segundos; `kg` 0 é sem carga. */
export type Exercise = {
  id: string
  name: string
  muscle: string
  sets: number
  reps: number
  kg: number
  rest: number
}

/** Uma série feita. `exercise` é o id do exercício na ficha; `n`, o número da série. */
export type Entry = {
  exercise: string
  name: string
  n: number
  reps: number
  kg: number
  at: string
}

export type Workout = Omit<Tables<'workouts'>, 'exercises'> & { exercises: Exercise[] }
export type WorkoutSession = Omit<Tables<'workout_sessions'>, 'plan' | 'entries'> & {
  plan: Exercise[]
  entries: Entry[]
}
