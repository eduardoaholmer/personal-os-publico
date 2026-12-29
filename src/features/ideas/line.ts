import { daysBetween, localDateKey } from '@/lib/dates'
import { answersIn, IDEA_STAGES, stageOf } from '@/lib/idea-rules'

import { type Idea } from './types'

/** Sem nenhuma decisão por tantos dias, a ideia está parada e a foto dela desbota. */
export const QUIET_DAYS = 14

export const quietDays = (idea: Idea, today: string, timeZone: string): number =>
  Math.max(0, daysBetween(localDateKey(new Date(idea.looked_at), timeZone), today))

/** Ainda é ideia: não virou projeto nem tarefa. */
export const isOpen = (idea: Idea): boolean => !idea.became_at

/** As paradas, da que espera há mais tempo para a mais recente. */
export function stuckIdeas(ideas: Idea[], today: string, timeZone: string): Idea[] {
  return ideas
    .filter((idea) => isOpen(idea) && quietDays(idea, today, timeZone) >= QUIET_DAYS)
    .sort((a, b) => a.looked_at.localeCompare(b.looked_at))
}

/**
 * A que fica na mão quando ninguém escolheu: a parada há mais tempo; sem paradas, a mais nova que ainda tem
 * pergunta sem resposta. `open` vem da mais nova para a mais antiga.
 */
export const inHand = (open: Idea[], stuck: Idea[]): Idea | undefined =>
  stuck[0] ?? open.find((idea) => answersIn(idea) < 3) ?? open[0]

/** Quanto a foto já se revelou, de 0 a 3. A ideia que a pessoa planejou à mão também aparece revelada. */
export const stepOf = (idea: Idea): number =>
  Math.max(answersIn(idea), [0, 1, 3][IDEA_STAGES.indexOf(stageOf(idea))] ?? 0)

export type Filter = 'all' | 'captured' | 'evaluating' | 'planned' | 'stuck'

/** Os filtros do varal, com quantas há em cada um. Os vazios não aparecem, a não ser o escolhido. */
export function filtersOf(open: Idea[], stuck: Idea[], chosen: Filter) {
  const lists: Array<{ id: Filter; label: string; ideas: Idea[] }> = [
    { id: 'all', label: 'Todas', ideas: open },
    { id: 'captured', label: 'Capturadas', ideas: open.filter((i) => stageOf(i) === 'captured') },
    { id: 'evaluating', label: 'Em avaliação', ideas: open.filter((i) => stageOf(i) === 'evaluating') },
    { id: 'planned', label: 'Planejadas', ideas: open.filter((i) => stageOf(i) === 'planned') },
    { id: 'stuck', label: 'Paradas', ideas: open.filter((i) => stuck.includes(i)) },
  ]
  return lists.filter(({ id, ideas }) => id === 'all' || id === chosen || ideas.length > 0)
}
