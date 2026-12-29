import { dueDay, isLate, type Task } from '@/features/tasks'
import { daysBetween, localDateKey, localTime, shortDate, weekdayName } from '@/lib/dates'

import { type Clock, type ProjectView } from './overview'
import { type Milestone } from './types'

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const near = (day: string, today: string) => {
  // O ano só ajuda quando está longe o bastante para confundir.
  const far = Math.abs(daysBetween(today, day)) > 180
  return shortDate(day, far ? Number(today.slice(0, 4)) : undefined)
}
/** "1 jan"; longe, com o ano. */
export const dateText = near

/** "hoje", "amanhã", "em 9 dias" ou "há 3 dias". */
export function awayText(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  if (days === -1) return 'ontem'
  return days > 0 ? `em ${days} dias` : `há ${-days} dias`
}

export type Due = { text: string; tone: 'late' | 'today' | 'plain' }

/** O prazo numa tarefa do quadro: "Hoje", "Terça", "5 jan 10:00", "! Atrasada, 22 dez". */
export function dueWords(task: Task, { now, today, timeZone }: Clock): Due | null {
  const day = dueDay(task, timeZone)
  if (!day || !task.due_at) return null
  const days = daysBetween(today, day)
  if (days < -1) return { text: `! Atrasada, ${near(day, today)}`, tone: 'late' }
  const name =
    days === -1
      ? 'Ontem'
      : days === 0
        ? 'Hoje'
        : days === 1
          ? 'Amanhã'
          : days < 7
            ? weekdayName(day)
            : near(day, today)
  const text = task.has_time ? `${name} ${localTime(new Date(task.due_at), timeZone)}` : name
  if (isLate(task, now, timeZone)) return { text: `! ${text}`, tone: 'late' }
  return { text, tone: days === 0 ? 'today' : 'plain' }
}

/** "2 de 4 marcos"; sem marcos, "2 de 5 tarefas". */
export function progressText({ milestones, tasks, open }: ProjectView): string {
  if (milestones.length)
    return `${milestones.filter((m) => m.completed_at).length} de ${count(milestones.length, 'marco', 'marcos')}`
  if (tasks.length) return `${tasks.length - open.length} de ${count(tasks.length, 'tarefa', 'tarefas')}`
  return 'Sem tarefas ainda'
}

export type Remaining = { text: string; late: number }

/** O que falta num marco: "Faltam 5 tarefas", com as atrasadas à parte. */
export function remainingText(tasks: Task[], { now, timeZone }: Clock): Remaining {
  if (!tasks.length) return { text: 'Nenhuma tarefa ligada a ele', late: 0 }
  const open = tasks.filter((t) => !t.completed_at)
  if (!open.length) return { text: 'Todas as tarefas feitas', late: 0 }
  return {
    text: `${open.length === 1 ? 'Falta' : 'Faltam'} ${count(open.length, 'tarefa', 'tarefas')}`,
    late: open.filter((t) => isLate(t, now, timeZone)).length,
  }
}

/** O número do letreiro, o que vem depois dele e o nome que fecha a frase. */
export type Said = { led: string; tone: 'lume' | 'cool' | 'late'; words: string; name?: string }

/** "9 dias até Site no ar", "0 dias: é hoje", "3 dias de atraso". */
export function countdown(name: string, day: string, today: string): Said {
  const days = daysBetween(today, day)
  if (days === 0) return { led: '0', tone: 'lume', words: 'dias: é hoje', name }
  const word = Math.abs(days) === 1 ? 'dia' : 'dias'
  return days < 0
    ? { led: `${-days}`, tone: 'late', words: `${word} de atraso`, name }
    : { led: `${days}`, tone: 'lume', words: `${word} até`, name }
}

/** O número da página do projeto: o marco escolhido no filtro ou, sem escolha, o próximo. */
export function projectHeadline(
  { milestones, tasks, open, nextMilestone }: ProjectView,
  chosen: Milestone | undefined,
  clock: Clock,
): { said: Said; note: Remaining } {
  const plain = (text: string): Remaining => ({ text, late: 0 })
  const milestone = chosen ?? nextMilestone
  if (milestone && !milestone.completed_at) {
    const linked = tasks.filter((t) => t.milestone_id === milestone.id)
    const left = linked.filter((t) => !t.completed_at).length
    return milestone.due_on
      ? {
          said: countdown(milestone.name, milestone.due_on, clock.today),
          note: remainingText(linked, clock),
        }
      : {
          said: {
            led: `${left}`,
            tone: 'cool',
            words: left === 1 ? 'tarefa aberta em' : 'tarefas abertas em',
            name: milestone.name,
          },
          note: plain('Com uma data, a tela conta os dias até ele'),
        }
  }
  if (chosen?.completed_at) {
    const linked = tasks.filter((t) => t.milestone_id === chosen.id).length
    const day = localDateKey(new Date(chosen.completed_at), clock.timeZone)
    return {
      said: {
        led: `${linked}`,
        tone: 'cool',
        words: linked === 1 ? 'tarefa em' : 'tarefas em',
        name: chosen.name,
      },
      note: plain(`Marco feito em ${near(day, clock.today)}`),
    }
  }
  if (milestones.length)
    return {
      said: {
        led: `${milestones.length}/${milestones.length}`,
        tone: 'cool',
        words: milestones.length === 1 ? 'marco feito' : 'marcos feitos',
      },
      note: plain(
        open.length ? `Ainda ${count(open.length, 'tarefa aberta', 'tarefas abertas')}` : 'Nada mais aberto',
      ),
    }
  return {
    said: {
      led: `${open.length}`,
      tone: 'cool',
      words: open.length === 1 ? 'tarefa aberta' : 'tarefas abertas',
    },
    note: plain(
      tasks.length
        ? `${tasks.length - open.length} de ${tasks.length} feitas. Sem marco, o progresso vem das tarefas`
        : 'Escreva a primeira tarefa no quadro',
    ),
  }
}
