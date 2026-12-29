import { type Task } from '@/features/tasks'
import { zonedToUtc } from '@/lib/dates'
import { parseCapture } from '@/lib/parse-capture'

import { type Clock, upperFirst } from './wall'

const TITLE_MAX = 500
/** "até", "no", "para" soltos antes do dia: saem junto com ele. */
const LINKING = String.raw`(?:(?:at[ée]|para|pra)\s+(?:a\s+|o\s+)?)?(?:(?:no|na|neste|nesta|pr[óo]xim[oa])\s+)*`
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** "A segunda versão" não é segunda-feira: dia da semana só vale no fim, com pontuação ou hora depois. */
const mayBeOrdinal = (text: string, token: string) =>
  /^(?:segunda|ter[çc]a|quarta|quinta|sexta)$/i.test(token) &&
  new RegExp(String.raw`(?:^|\s)${escape(token)}\s+(?!(?:[àa]s|de|[àa]|e|ou)\s)\p{L}`, 'iu').test(text)

export type ItemTask = Pick<Task, 'title' | 'due_at' | 'has_time' | 'priority'> & { day: string | null }

/** O item como tarefa, lido como na captura rápida: a data sai do título e vira o prazo. */
export function readItem(text: string, { today, timeZone }: Pick<Clock, 'today' | 'timeZone'>): ItemTask {
  const whole = text.replace(/\s+/g, ' ').trim()
  const read = (from: string, ignore: string[] = []) =>
    parseCapture(from, { today, workspaces: [], ignore: ['workspace', ...ignore] })
  let parsed = read(whole)
  if (parsed.day?.token && mayBeOrdinal(whole, parsed.day.token)) parsed = read(whole, [parsed.day.key])
  if (parsed.day?.token) {
    const linked = new RegExp(
      String.raw`(^|\s)${LINKING}(?=${escape(parsed.day.token)}(?:$|[\s,.;!?]))`,
      'iu',
    )
    parsed = read(whole.replace(linked, '$1'))
  }
  const { day, time, priority } = parsed
  // Sobrou só a data: ela é o próprio assunto.
  const title = parsed.title.replace(/\s+([,.;!?])/g, '$1').replace(/^[,.;]\s*|[,;]$/g, '') || whole
  const kept = parsed.title ? day?.value : undefined
  return {
    title: upperFirst(title).slice(0, TITLE_MAX),
    day: kept ?? null,
    due_at: kept
      ? time
        ? zonedToUtc(kept, time.value, timeZone).toISOString()
        : `${kept}T00:00:00.000Z`
      : null,
    has_time: Boolean(kept && time),
    priority: priority?.value ?? 'medium',
  }
}
