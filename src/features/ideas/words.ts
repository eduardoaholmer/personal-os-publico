import { agoText, daysBetween, localDateKey } from '@/lib/dates'
import { answerOf, type IdeaAnswer, IDEA_QUESTIONS, stageOf } from '@/lib/idea-rules'

import { quietDays } from './line'
import { type Idea, STAGE_LABELS } from './types'

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "Em avaliação". */
export const stageText = (idea: Idea) => STAGE_LABELS[stageOf(idea)].one

type Clock = { today: string; timeZone: string }

/** Quando foi anotada: "hoje", "há 12 dias". */
export const bornText = (idea: Idea, { today, timeZone }: Clock) =>
  agoText(daysBetween(localDateKey(new Date(idea.created_at), timeZone), today))

export const quietText = (idea: Idea, { today, timeZone }: Clock) =>
  `${quietDays(idea, today, timeZone)} dias`

/** "a, b e c". */
export const listText = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : (parts[0] ?? '')

/** Em que cada resposta se transforma, e um exemplo para começar a escrever. */
export const QUESTIONS: Array<{ id: IdeaAnswer; text: string; becomes: string; example: string }> = [
  {
    id: 'for_whom',
    text: IDEA_QUESTIONS.for_whom,
    becomes: 'Vira a descrição do projeto.',
    example: 'Para mim, para a equipe, para os vizinhos…',
  },
  {
    id: 'to_find_out',
    text: IDEA_QUESTIONS.to_find_out,
    becomes: 'Vira uma dúvida em Decisões.',
    example: 'Quanto custa, quem topa, se já existe…',
  },
  {
    id: 'first_step',
    text: IDEA_QUESTIONS.first_step,
    becomes: 'Vira a primeira tarefa.',
    example: 'Algo que caiba em meia hora…',
  },
]

/** O que vai dentro do projeto se ele nascer agora. */
export function projectText(idea: Idea): string {
  const parts = [
    answerOf(idea, 'for_whom') || idea.notes.trim() ? 'a descrição' : '',
    answerOf(idea, 'to_find_out') ? 'uma dúvida em Decisões' : '',
    answerOf(idea, 'first_step') ? 'a primeira tarefa' : '',
  ].filter(Boolean)
  return parts.length
    ? `O projeto já nasce com ${listText(parts)}.`
    : 'As respostas vão junto quando ela virar projeto.'
}
