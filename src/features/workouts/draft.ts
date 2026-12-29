import { type WorkoutFields } from './api'
import { type ExerciseLine } from './lines'
import { type Exercise, type Workout } from './types'

/** Formulário da ficha: números em texto, para dar para apagar e digitar. */
export type ExerciseDraft = Record<'id' | 'name' | 'muscle' | 'sets' | 'reps' | 'kg' | 'rest', string>
export type WorkoutDraft = { name: string; focus: string; workspaceId: string; exercises: ExerciseDraft[] }
export type WorkoutErrors = {
  name?: string
  exercises?: string
  /** Primeiro problema de cada exercício, pelo id. */
  byExercise: Record<string, string>
}

export const newExercise = (): ExerciseDraft => ({
  id: crypto.randomUUID(),
  name: '',
  muscle: '',
  sets: '3',
  reps: '10',
  kg: '',
  rest: '90',
})

export const draftOf = (workout: Workout | undefined, workspaceId: string): WorkoutDraft => ({
  name: workout?.name ?? '',
  focus: workout?.focus ?? '',
  workspaceId: workout?.workspace_id ?? workspaceId,
  exercises: (workout?.exercises ?? []).map(exerciseDraft),
})

const exerciseDraft = (e: Exercise): ExerciseDraft => ({
  ...e,
  sets: String(e.sets),
  reps: String(e.reps),
  kg: e.kg ? String(e.kg).replace('.', ',') : '',
  rest: String(e.rest),
})

/** O que foi escrito em linhas, para continuar pelos campos. */
export const draftFromLines = (name: string, workspaceId: string, lines: ExerciseLine[]): WorkoutDraft => ({
  name,
  focus: '',
  workspaceId,
  exercises: lines.map((line) => exerciseDraft({ id: crypto.randomUUID(), ...line })),
})

const parse = (text: string) => (text.trim() === '' ? 0 : Number(text.trim().replace(',', '.')))

const LIMITS = [
  ['sets', 1, 20, 'séries', true],
  ['reps', 1, 200, 'repetições', true],
  ['kg', 0, 1000, 'carga', false],
  ['rest', 0, 900, 'descanso', true],
] as const

function problemOf(draft: ExerciseDraft): string | undefined {
  if (!draft.name.trim()) return 'Dê um nome ao exercício.'
  for (const [field, min, max, label, whole] of LIMITS) {
    const value = parse(draft[field])
    if (!Number.isFinite(value) || value < min || value > max || (whole && !Number.isInteger(value)))
      return `Confira ${label}: de ${min} a ${max}.`
  }
  return undefined
}

/** Os campos prontos para gravar, ou os problemas em linguagem simples. */
export function readDraft(draft: WorkoutDraft): { fields: WorkoutFields } | { errors: WorkoutErrors } {
  const errors: WorkoutErrors = { byExercise: {} }
  if (!draft.name.trim()) errors.name = 'Dê um nome à ficha, como “Treino A”.'
  if (!draft.exercises.length) errors.exercises = 'Adicione pelo menos um exercício.'
  for (const exercise of draft.exercises) {
    const problem = problemOf(exercise)
    if (problem) errors.byExercise[exercise.id] = problem
  }
  if (errors.name || errors.exercises || Object.keys(errors.byExercise).length) return { errors }
  return {
    fields: {
      name: draft.name.trim(),
      focus: draft.focus.trim(),
      workspace_id: draft.workspaceId,
      exercises: draft.exercises.map((e): Exercise => ({
        id: e.id,
        name: e.name.trim(),
        muscle: e.muscle.trim(),
        sets: parse(e.sets),
        reps: parse(e.reps),
        kg: Math.round(parse(e.kg) * 100) / 100,
        rest: parse(e.rest),
      })),
    },
  }
}

/** Troca de lugar com o vizinho (-1 sobe, +1 desce). */
export function moveExercise(list: ExerciseDraft[], id: string, delta: -1 | 1): ExerciseDraft[] {
  const from = list.findIndex((e) => e.id === id)
  const [item, other] = [list[from], list[from + delta]]
  if (!item || !other) return list
  return list.map((e) => (e === item ? other : e === other ? item : e))
}
