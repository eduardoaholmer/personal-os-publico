import { type Frequency, formatFrequency, parseFrequency } from '@/lib/frequency'

import { type GoalFields, type HabitFields, type NewGoal } from './api'
import { type Goal, type Habit } from './types'

/** Formulário do hábito: os três tipos guardam a sua escolha enquanto a pessoa decide. */
export type HabitDraft = {
  name: string
  kind: Frequency['kind']
  days: number[]
  times: number
  source: Habit['source']
  remindAt: string
  workspaceId: string
}
export type HabitErrors = { name?: string; days?: string }

export function habitDraft(habit: HabitFields): HabitDraft {
  const frequency = parseFrequency(habit.frequency)
  return {
    name: habit.name,
    kind: frequency.kind,
    days: frequency.kind === 'days' ? frequency.days : [],
    times: frequency.kind === 'week' ? frequency.times : 3,
    source: habit.source,
    remindAt: habit.remind_at ?? '',
    workspaceId: habit.workspace_id,
  }
}

export function readHabit(draft: HabitDraft): { fields: HabitFields } | { errors: HabitErrors } {
  const errors: HabitErrors = {}
  if (!draft.name.trim()) errors.name = 'Dê um nome ao hábito, como “Ler 20 minutos”.'
  if (draft.kind === 'days' && !draft.days.length) errors.days = 'Escolha pelo menos um dia.'
  if (errors.name || errors.days) return { errors }
  return {
    fields: {
      name: draft.name.trim(),
      frequency: formatFrequency(
        draft.kind === 'days'
          ? { kind: 'days', days: draft.days }
          : draft.kind === 'week'
            ? { kind: 'week', times: draft.times }
            : { kind: 'daily' },
      ),
      source: draft.source,
      remind_at: draft.remindAt || null,
      workspace_id: draft.workspaceId,
    },
  }
}

/** `counts`: "workouts", "habit:<id>" ou "project:<id>". Não muda depois de criada. */
export type GoalDraft = { name: string; counts: string; target: string; startsOn: string; endsOn: string }
export type GoalErrors = { name?: string; target?: string; startsOn?: string; endsOn?: string }

/** Meta nova vale para o ano inteiro, até a pessoa mudar. */
export const goalDraft = (goal: Goal | undefined, today: string): GoalDraft => ({
  name: goal?.name ?? '',
  counts: goal ? countsOf(goal) : 'workouts',
  target: goal ? String(goal.target) : '',
  startsOn: goal?.starts_on ?? `${today.slice(0, 4)}-01-01`,
  endsOn: goal ? (goal.ends_on ?? '') : `${today.slice(0, 4)}-12-31`,
})

const countsOf = (goal: Goal) =>
  goal.source === 'workouts' ? 'workouts' : `${goal.source}:${goal.habit_id ?? goal.project_id}`

export function readCounts(counts: string): Pick<NewGoal, 'source' | 'habit_id' | 'project_id'> {
  const [source, id = null] = counts.split(':')
  if (source === 'habit') return { source, habit_id: id, project_id: null }
  if (source === 'project') return { source, habit_id: null, project_id: id }
  return { source: 'workouts', habit_id: null, project_id: null }
}

export function readGoal(draft: GoalDraft): { fields: GoalFields } | { errors: GoalErrors } {
  const errors: GoalErrors = {}
  const target = Number(draft.target.trim())
  if (!draft.name.trim()) errors.name = 'Dê um nome à meta, como “Ler 12 livros”.'
  if (!Number.isInteger(target) || target < 1 || target > 100_000)
    errors.target = 'Use um número inteiro, a partir de 1.'
  if (!draft.startsOn) errors.startsOn = 'Escolha a data de início.'
  if (draft.endsOn && draft.endsOn < draft.startsOn) errors.endsOn = 'O fim precisa vir depois do início.'
  if (Object.keys(errors).length) return { errors }
  return {
    fields: {
      name: draft.name.trim(),
      target,
      starts_on: draft.startsOn,
      ends_on: draft.endsOn || null,
    },
  }
}
