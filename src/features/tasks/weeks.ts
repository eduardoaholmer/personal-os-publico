import {
  addDays,
  daysBetween,
  localDateKey,
  localTime,
  relativeDayLabel,
  weekdayName,
  weekdayOf,
} from '@/lib/dates'

import { doneOn, dueDay } from './grouping'
import { type Task } from './types'

const DAYS = 14
/**
 * Até onde a faixa anda, em semanas. Para trás, só até a semana passada: o app guarda as feitas dos
 * últimos 15 dias, e um dia mais antigo pareceria vazio.
 */
export const FIRST_SHIFT = -1
export const LAST_SHIFT = 3

/** Os 14 dias da faixa, a partir do começo da semana de hoje. `shift` anda uma semana por vez. */
export function twoWeeks(today: string, weekStart: number, shift = 0): string[] {
  const first = addDays(today, 7 * shift - ((weekdayOf(today) - weekStart + 7) % 7))
  return Array.from({ length: DAYS }, (_, i) => addDays(first, i))
}

/** O que um dia tem: as feitas nele e as que ainda estão marcadas para ele. */
export function dayTasks(tasks: Task[], day: string, timeZone: string): { done: Task[]; open: Task[] } {
  return {
    done: doneOn(tasks, day, timeZone),
    open: tasks.filter((t) => !t.completed_at && dueDay(t, timeZone) === day),
  }
}

export type QuickDay = { day: string; label: string }

/** Para onde se adia quase sempre: hoje, amanhã e o próximo sábado e segunda que ainda não apareceram. */
export function quickDays(today: string): QuickDay[] {
  const next = (weekday: number) => addDays(today, (weekday - weekdayOf(today) + 7) % 7)
  return [
    { day: today, label: 'Hoje' },
    { day: addDays(today, 1), label: 'Amanhã' },
    ...[next(6), next(1)]
      .filter((day) => daysBetween(today, day) > 1)
      .sort()
      .map((day) => ({ day, label: weekdayName(day) })),
  ]
}

/** Quando é a próxima tarefa depois de hoje: "amanhã, 10:00". */
export function nextTaskWhen(tasks: Task[], today: string, timeZone: string): string | null {
  const next = tasks
    .map((task) => ({ task, day: dueDay(task, timeZone) }))
    .filter(({ task, day }) => !task.completed_at && day !== null && day > today)
    // No mesmo dia, a que tem hora vem antes: é a que não espera.
    .sort(
      (a, b) =>
        (a.day as string).localeCompare(b.day as string) ||
        Number(b.task.has_time) - Number(a.task.has_time) ||
        (a.task.due_at as string).localeCompare(b.task.due_at as string),
    )[0]
  if (!next) return null
  const day = relativeDayLabel(next.day as string, today).toLocaleLowerCase('pt-BR')
  return next.task.has_time ? `${day}, ${localTime(new Date(next.task.due_at as string), timeZone)}` : day
}

/** Há quanto tempo uma tarefa sem data espera: "nova", "há 1 dia", "há 34 dias". */
export function waitingText(task: Pick<Task, 'created_at'>, today: string, timeZone: string): string {
  const days = daysBetween(localDateKey(new Date(task.created_at), timeZone), today)
  if (days <= 0) return 'nova'
  return days === 1 ? 'há 1 dia' : `há ${days} dias`
}
