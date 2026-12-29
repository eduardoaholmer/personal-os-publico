import { dueDay, dueLabel, isLate, type Task } from '@/features/tasks'
import { daysBetween, localTime, shortDate } from '@/lib/dates'

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "sala, cozinha e quarto". */
export function listText(parts: string[]): string {
  if (parts.length < 2) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`
}

/** "ontem" ou "há 3 dias". */
const ago = (days: number) => (days === 1 ? 'ontem' : `há ${days} dias`)

/** "vence hoje", "vence em 2 dias", "venceu ontem". */
export function dueText(day: string, today: string): string {
  const ahead = daysBetween(today, day)
  if (ahead < 0) return `venceu ${ago(-ahead)}`
  return ahead === 0 ? 'vence hoje' : ahead === 1 ? 'vence amanhã' : `vence em ${ahead} dias`
}

/** Marco a até tantos dias já pede atenção. */
export const SOON_DAYS = 3

/** Quando é o próximo marco: "! em 2 dias" de perto, "30 dez" de longe. */
export function milestoneWhen(day: string, today: string): { text: string; soon: boolean } {
  const soon = daysBetween(today, day) <= SOON_DAYS
  return soon
    ? { text: `! ${dueText(day, today).replace('vence ', '')}`, soon }
    : { text: shortDate(day, Number(today.slice(0, 4))), soon }
}

/** O que a linha da tarefa diz na ponta: um aviso, a hora, a prioridade ou o dia. */
export function taskTag(
  task: Task,
  { now, today, timeZone }: { now: Date; today: string; timeZone: string },
): { text: string; tone: 'late' | 'strong' | 'plain' } {
  if (task.completed_at) return { text: '✓ Feita', tone: 'plain' }
  const day = dueDay(task, timeZone)
  const late = isLate(task, now, timeZone)
  if (late && day && day < today) return { text: `! Venceu ${ago(daysBetween(day, today))}`, tone: 'late' }
  if (day === today && task.has_time && task.due_at) {
    const time = localTime(new Date(task.due_at), timeZone).replace(/^0/, '')
    return late ? { text: `! ${time}`, tone: 'late' } : { text: time, tone: 'strong' }
  }
  if (task.priority === 'high') return { text: '↑ Alta', tone: 'strong' }
  return { text: dueLabel(task, today, timeZone), tone: 'plain' }
}

/** As feitas nesta semana corrida contra a anterior. */
export function paceText(done: number, before: number): string {
  if (done === before) return 'O mesmo que nos 7 anteriores'
  return done > before
    ? `↑ ${done - before} a mais que nos 7 anteriores`
    : `↓ ${before - done} a menos que nos 7 anteriores`
}
