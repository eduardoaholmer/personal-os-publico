/** As três perguntas de uma ideia e a etapa que sai delas. A regra é a mesma no app e no conector do Claude. */

export type IdeaStage = 'captured' | 'evaluating' | 'planned'
/** Da anotada à pronta para começar. */
export const IDEA_STAGES: IdeaStage[] = ['captured', 'evaluating', 'planned']

export type IdeaAnswer = 'for_whom' | 'to_find_out' | 'first_step'
export const IDEA_ANSWERS: IdeaAnswer[] = ['for_whom', 'to_find_out', 'first_step']
export const IDEA_QUESTIONS: Record<IdeaAnswer, string> = {
  for_whom: 'Para quem é?',
  to_find_out: 'O que falta descobrir?',
  first_step: 'Qual é o primeiro passo?',
}
/** Cabe numa pergunta de Decisões e no título de uma tarefa, que é no que elas se transformam. */
export const MAX_ANSWER = 300

/** Uma cópia guardada no aparelho antes desta versão ainda não traz as respostas. */
type Answers = Partial<Record<IdeaAnswer, string>>

export const answerOf = (idea: Answers, question: IdeaAnswer): string => idea[question]?.trim() ?? ''

/** Quantas das três já têm resposta. */
export const answersIn = (idea: Answers): number =>
  IDEA_ANSWERS.filter((question) => answerOf(idea, question)).length

const BY_ANSWERS: IdeaStage[] = ['captured', 'evaluating', 'evaluating', 'planned']

/**
 * A etapa vem das respostas: 1 ou 2, avaliando; 3, planejada. A gravada é só um piso: a ideia que a pessoa
 * já tinha movido à mão fica onde estava.
 */
export function stageOf(idea: Answers & { stage: string }): IdeaStage {
  const rank = Math.max(
    IDEA_STAGES.indexOf(BY_ANSWERS[answersIn(idea)] ?? 'captured'),
    IDEA_STAGES.indexOf(idea.stage as IdeaStage),
  )
  return IDEA_STAGES[rank] ?? 'captured'
}

/** "Para quem é? A turma toda": as respostas em linhas, para quando a ideia vira uma tarefa só. */
export const answersAsText = (idea: Answers): string =>
  IDEA_ANSWERS.filter((question) => answerOf(idea, question))
    .map((question) => `${IDEA_QUESTIONS[question]} ${answerOf(idea, question)}`)
    .join('\n')
