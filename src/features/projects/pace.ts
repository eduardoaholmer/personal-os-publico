import { type Task } from '@/features/tasks'
import { addDays, daysBetween, localDateKey } from '@/lib/dates'

import { type Clock, type ProjectView } from './overview'
import { type Milestone } from './types'
import { count } from './words'

/** O ritmo olha as últimas quatro semanas. */
const WINDOW = 28
/** Projeto que começou ontem ainda não tem ritmo: a conta usa pelo menos uma semana. */
const SHORTEST = 7
/** Com menos que isto, a comparação seria chute. */
export const ENOUGH = 3

export type Pace = {
  /** Concluídas na janela. */
  done: number
  /** Dias da janela: menos que quatro semanas em projeto novo. */
  days: number
  /** Tarefas por dia; zero enquanto não há o bastante para dizer. */
  perDay: number
  /** Concluídas por semana, da mais antiga para esta. */
  weeks: number[]
}

/** Em que ritmo as tarefas do projeto são concluídas. */
export function paceOf(tasks: Task[], { today, timeZone }: Clock): Pace {
  const dayOf = (iso: string) => localDateKey(new Date(iso), timeZone)
  const start = tasks
    .flatMap((task) => [task.created_at, task.completed_at ?? ''])
    .filter(Boolean)
    .map(dayOf)
    .reduce((a, b) => (b < a ? b : a), today)
  const ago = tasks
    .flatMap((task) => (task.completed_at ? [daysBetween(dayOf(task.completed_at), today)] : []))
    .filter((days) => days >= 0 && days < WINDOW)
  const days = Math.min(WINDOW, Math.max(SHORTEST, daysBetween(start, today)))
  return {
    done: ago.length,
    days,
    perDay: ago.length >= ENOUGH ? ago.length / days : 0,
    weeks: [3, 2, 1, 0].map((week) => ago.filter((d) => Math.floor(d / 7) === week).length),
  }
}

/** O caminho até um marco: quanto tempo há e quanto as tarefas levariam no ritmo de agora. */
export type Leg = {
  milestone: Milestone
  /** Tarefas ligadas a ele, e as que faltam. */
  total: number
  open: number
  /** Abertas de marcos que vencem antes: também precisam ser feitas até lá. */
  before: number
  /** Dias até a data; atrasado é zero, e sem data não há. */
  room: number | null
  late: number
  /** Dias que faltam no ritmo de agora. Sem ritmo, ou sem nada aberto, não há. */
  needs: number | null
  /** O dia em que ficaria pronto nesse ritmo. */
  ready: string | null
  /** Quantos dias passa da data; negativo é folga. */
  over: number
}

/** Um trecho por marco aberto, na ordem das datas. */
export function legsOf({ milestones, tasks }: ProjectView, pace: Pace, { today }: Clock): Leg[] {
  let sum = 0
  return milestones
    .filter((m) => !m.completed_at)
    .map((milestone) => {
      const linked = tasks.filter((t) => t.milestone_id === milestone.id)
      const open = linked.filter((t) => !t.completed_at).length
      const before = sum
      sum += open
      const away = milestone.due_on ? daysBetween(today, milestone.due_on) : null
      const room = away === null ? null : Math.max(0, away)
      const needs = pace.perDay && open ? Math.ceil(sum / pace.perDay) : null
      return {
        milestone,
        total: linked.length,
        open,
        before,
        room,
        late: away !== null && away < 0 ? -away : 0,
        needs,
        ready: needs === null ? null : addDays(today, needs),
        over: needs === null || room === null ? 0 : needs - room,
      }
    })
}

/** O que falta e se cabe. `said` é a parte que ganha cor, e o sinal dela vai escrito. */
export type Verdict = { before?: string; said?: string; tone?: 'ok' | 'late' | 'over'; after?: string }

export function verdictOf(leg: Leg): Verdict {
  const { total, open, room, late, needs, over } = leg
  if (!total) return { before: 'Nenhuma tarefa ligada a ele.' }
  if (!open) return { said: '✓ Tudo feito.', tone: 'ok', after: 'Já dá para concluir o marco.' }
  if (late)
    return {
      said: `! ${count(late, 'dia', 'dias')} de atraso.`,
      tone: 'late',
      after: open === 1 ? 'Falta 1 tarefa.' : `Faltam ${open} tarefas.`,
    }
  const tasks = count(open, 'tarefa', 'tarefas')
  if (room === null) return { before: `${tasks}, sem data.` }
  const before = `${tasks} para ${room ? count(room, 'dia', 'dias') : 'hoje'}.`
  if (needs === null) return { before }
  if (over > 0)
    return {
      before,
      said: `! No seu ritmo, passa ${count(over, 'dia', 'dias')}${leg.before ? ', contando o que vem antes' : ''}.`,
      tone: 'over',
    }
  const spare = over ? (over === -1 ? ', e sobra 1 dia' : `, e sobram ${-over} dias`) : ''
  return { before, said: `✓ Cabe${spare}.`, tone: 'ok' }
}

/** A data que o ritmo sugere: só quando a de agora não basta, ou ainda não existe. */
export const suggestedDay = ({ over, room, ready }: Leg): string | null =>
  ready && (over > 0 || room === null) ? ready : null

/** "Uma tarefa a cada 3 dias, nas últimas 4 semanas." */
export function paceText({ done, days, perDay }: Pace): string {
  if (!perDay) return `Conclua ${done ? 'mais ' : ''}${left(ENOUGH - done)} para eu comparar com as datas.`
  const each = days / done
  const rhythm =
    perDay >= 1.5
      ? `${Math.round(perDay)} tarefas por dia`
      : each < 1.5
        ? 'Uma tarefa por dia'
        : `Uma tarefa a cada ${Math.round(each)} dias`
  const weeks = Math.ceil(days / 7)
  return `${rhythm}, ${weeks === 1 ? 'na última semana' : `nas últimas ${weeks} semanas`}.`
}

const left = (n: number) => (n === 1 ? 'uma tarefa' : n === 2 ? 'duas tarefas' : 'três tarefas')

/** O primeiro marco que não cabe no ritmo: é ele que ganha a previsão na estrada. */
export const firstOver = (legs: Leg[]): (Leg & { ready: string }) | undefined =>
  legs.find((leg): leg is Leg & { ready: string } => leg.over > 0 && leg.ready !== null)
