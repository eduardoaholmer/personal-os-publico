import { type Tables } from '@/lib/database.types'
import { daysBetween, localDateKey, weekdayName } from '@/lib/dates'

import { type Marked } from './columns'
import { type Clock } from './overview'
import { dateText } from './words'

export type Decision = Tables<'project_decisions'>

/** Mais opções que isto e a escolha vira outra lista. */
export const MAX_OPTIONS = 6
export const MAX_QUESTION = 300
/** Cabe em três linhas no celular. */
export const MAX_OPTION = 80
export const MAX_REASON = 2000

export const isOpen = (d: Decision) => !d.decided_at

const FAR = '9999'

/** Em aberto: a que tem prazo mais perto primeiro e, sem prazo, a que espera há mais tempo. */
export const openOnes = (decisions: Decision[]): Decision[] =>
  decisions
    .filter(isOpen)
    .sort(
      (a, b) =>
        (a.due_on ?? FAR).localeCompare(b.due_on ?? FAR) ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id),
    )

/** Decididas: a mais recente primeiro. */
export const decidedOnes = (decisions: Decision[]): Decision[] =>
  decisions
    .filter((d) => !isOpen(d))
    .sort((a, b) => Date.parse(b.decided_at as string) - Date.parse(a.decided_at as string))

/** As de um marco só, as que não têm marco ou todas. */
export function decisionsIn(decisions: Decision[], marked: Marked, ids: ReadonlySet<string>): Decision[] {
  if (marked === 'all') return decisions
  if (marked === 'none') return decisions.filter((d) => !d.milestone_id || !ids.has(d.milestone_id))
  return decisions.filter((d) => d.milestone_id === marked)
}

export type Limit = { text: string; late: boolean }

/** "Decidir até sábado", "Decidir hoje", "! Era para ontem". Sem prazo, nada. */
export function limitText(due: string | null, today: string): Limit | null {
  if (!due) return null
  const days = daysBetween(today, due)
  if (days < 0) return { text: `! Era para ${days === -1 ? 'ontem' : dateText(due, today)}`, late: true }
  return { text: days ? `Decidir até ${untilText(due, today)}` : 'Decidir hoje', late: false }
}

/** "amanhã", "sábado" ou "12 jan". */
export function untilText(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  return days > 1 && days < 7 ? weekdayName(day).toLocaleLowerCase('pt-BR') : dateText(day, today)
}

/** Quando algo aconteceu: "Hoje", "Ontem" ou "19 dez". */
export function whenText(iso: string, { today, timeZone }: Clock): string {
  const day = localDateKey(new Date(iso), timeZone)
  const days = daysBetween(day, today)
  return days <= 0 ? 'Hoje' : days === 1 ? 'Ontem' : dateText(day, today)
}

/** O dia da decisão na estrada: quando foi tomada, até quando se decide ou, sem prazo, hoje. */
export const decisionDay = (d: Decision, { today, timeZone }: Clock): string =>
  d.decided_at ? localDateKey(new Date(d.decided_at), timeZone) : (d.due_on ?? today)

const fold = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')

/** A lista com a opção nova, ou nada se ela está em branco, repetida ou não cabe. */
export function withOption(options: string[], text: string): string[] | null {
  const option = text.trim().replace(/\s+/g, ' ').slice(0, MAX_OPTION)
  if (!option || options.length >= MAX_OPTIONS) return null
  return options.some((o) => fold(o) === fold(option)) ? null : [...options, option]
}

/** O que ficou de lado: "Servidor próprio, Outra hospedagem". */
export const passedOver = ({ options, choice }: Decision): string[] => options.filter((o) => o !== choice)
