import { type Exercise, type WorkoutSession } from './types'

/** Altura da anilha, em %: a carga perto da maior da barra. Sem carga também aparece, baixinha. */
export const plateHeight = (kg: number, top: number) =>
  kg > 0 ? Math.max(24, Math.min(100, Math.round((kg / top) * 100))) : 18

export const topLoad = (kgs: number[]) => Math.max(1, ...kgs)

/** Quantos por fileira, para nenhuma barra ficar com uma sobra sozinha: 7 em até 6 dá 4 e 3. */
export const perRow = (total: number, max: number) =>
  total <= max ? total : Math.ceil(total / Math.ceil(total / max))

export const setsOf = (exercises: Exercise[]) => exercises.reduce((sum, e) => sum + e.sets, 0)

/** O treino inteiro em anilhas: cada série da ficha com a carga feita, ou null se ela não saiu. */
export function platesOf(session: WorkoutSession) {
  return session.plan.map((exercise) => ({
    exercise,
    sets: Array.from({ length: exercise.sets }, (_, i) => {
      const entry = session.entries.find((e) => e.exercise === exercise.id && e.n === i + 1)
      return { n: i + 1, kg: entry?.kg ?? exercise.kg, entry }
    }),
  }))
}
