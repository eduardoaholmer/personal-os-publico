import { type Tables } from '@/lib/database.types'
import { type IdeaStage } from '@/lib/idea-rules'

/** `stage` é só o piso gravado: a etapa que se mostra vem de `stageOf`. */
export type Idea = Tables<'ideas'>

export const STAGE_LABELS: Record<IdeaStage, { one: string; many: string }> = {
  captured: { one: 'Capturada', many: 'Capturadas' },
  evaluating: { one: 'Em avaliação', many: 'Em avaliação' },
  planned: { one: 'Planejada', many: 'Planejadas' },
}
