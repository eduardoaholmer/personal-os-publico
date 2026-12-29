import { workText } from '@/features/projects'
import { hours } from '@/features/studies'
import { daysBetween, localTime, shortDate, weekdayName } from '@/lib/dates'

import { type Coming, type PastDay, type Pending } from './logic'

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const lower = (text: string) => text.toLocaleLowerCase('pt-BR')
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`

export const dayWord = (day: string) => lower(weekdayName(day))
export const dayNumber = (day: string) => Number(day.slice(8))
/** "quarta, 30" */
export const dayText = (day: string) => `${dayWord(day)}, ${dayNumber(day)}`
/** "Quarta, 30 dez" */
export const dayTitle = (day: string) => `${weekdayName(day)}, ${shortDate(day)}`

/** Para onde passou: "hoje", "amanhã" ou "quarta, 30". */
export function toDay(day: string, today: string): string {
  const away = daysBetween(today, day)
  return away === 0 ? 'hoje' : away === 1 ? 'amanhã' : dayText(day)
}

/** "hoje, 9:00", "ontem", "quarta, 23" ou, mais longe, "12 nov". */
export function dueText(item: Pending, today: string, timeZone: string): string {
  if (!item.due) return ''
  const ago = daysBetween(item.due, today)
  if (ago === 0) {
    const at = item.kind === 'task' && item.task.due_at
    return at ? `hoje, ${localTime(new Date(at), timeZone).replace(/^0/, '')}` : 'hoje'
  }
  if (ago === 1) return 'ontem'
  return ago < 7 ? dayText(item.due) : shortDate(item.due, Number(today.slice(0, 4)))
}

/** "criada hoje", "criada há 24 dias". */
export function ageText(createdOn: string, today: string): string {
  const days = Math.max(0, daysBetween(createdOn, today))
  return days === 0 ? 'criada hoje' : days === 1 ? 'criada ontem' : `criada há ${days} dias`
}

/** O dia que passou, para quem não vê os traços. */
export function pastText(day: PastDay): string {
  const said = [
    day.tasks.length && count(day.tasks.length, 'tarefa feita', 'tarefas feitas'),
    day.milestones.length && count(day.milestones.length, 'marco concluído', 'marcos concluídos'),
    day.workouts.length && count(day.workouts.length, 'treino', 'treinos'),
    day.study && `${hours(day.study)} de estudo`,
    day.meetings.length && count(day.meetings.length, 'compromisso', 'compromissos'),
    ...day.code.map((work) => `${workText(work)} em ${work.project}`),
    day.late.length && count(day.late.length, 'atrasada', 'atrasadas'),
  ].filter(Boolean) as string[]
  return listOf(said) || 'nada concluído'
}

/** Como a próxima semana começa: "às 9:00, com Reunião". */
export function openingOf(items: Coming[]): { time: string | null; title: string } | null {
  const first = items.find((item) => item.time) ?? items[0]
  return first ? { time: first.time, title: first.title } : null
}
