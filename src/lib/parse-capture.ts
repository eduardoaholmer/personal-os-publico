import { addDays, weekdayOf } from './dates'
import { normalize } from './text'

export { normalize }

/**
 * Parser da captura rápida: lê espaço (#trabalho), prioridade (!alta), dia (hoje, amanhã,
 * seg… dom) e hora (10h, 10h30, 10:30) de um texto livre. O resto vira título.
 * Cada leitura traz o trecho original e uma chave para o usuário desfazê-la.
 */

export type CaptureWorkspace = { id: string; name: string }
export type CapturePriority = 'high' | 'medium' | 'low'
export type CaptureField = 'workspace' | 'priority' | 'day' | 'time' | 'until'

type Reading<T> = {
  value: T
  /** Trecho do texto que gerou a leitura. */
  token: string
  /** "campo:trecho sem acento", usada em `ignore` para desfazer só esta leitura. */
  key: string
}

export type ParsedCapture = {
  title: string
  workspace?: { id: string; name: string; token: string; key: string }
  priority?: Reading<CapturePriority>
  /** Dia no formato YYYY-MM-DD. `implicit` quando só veio a hora (vale hoje). */
  day?: Reading<string> & { implicit?: boolean }
  /** Hora no formato HH:mm. */
  time?: Reading<string>
  /** Até que horas, só na leitura de evento ("das 15h às 16h"). */
  until?: Reading<string>
}

export type ParseOptions = {
  /** Hoje no fuso do perfil (YYYY-MM-DD). */
  today: string
  workspaces: CaptureWorkspace[]
  /** Leituras desfeitas: um campo inteiro ("day") ou uma leitura ("day:sex"). */
  ignore?: Iterable<string>
  /** Evento: lê também até que horas vai ("10h às 11h30") e o dia do mês ("14/1", "dia 14"). */
  event?: boolean
}

// Fim de palavra: espaço, fim do texto ou pontuação.
const END = String.raw`(?=$|[\s,.;!?])`

const DAY_WORDS: Array<[RegExp, number | 'today' | 'tomorrow']> = [
  [/^hoje$/, 'today'],
  [/^amanha$/, 'tomorrow'],
  [/^dom(ingo)?$/, 0],
  [/^seg(unda(-feira)?)?$/, 1],
  [/^ter(ca(-feira)?)?$/, 2],
  [/^qua(rta(-feira)?)?$/, 3],
  [/^qui(nta(-feira)?)?$/, 4],
  [/^sex(ta(-feira)?)?$/, 5],
  [/^sab(ado)?$/, 6],
]

const DAY_RE = new RegExp(
  String.raw`(^|\s)(hoje|amanh[ãa]|domingo|dom|segunda-feira|segunda|seg|ter[çc]a-feira|ter[çc]a|ter|quarta-feira|quarta|qua|quinta-feira|quinta|qui|sexta-feira|sexta|sex|s[áa]bado|s[áa]b)${END}`,
  'giu',
)
const TIME_RE = new RegExp(String.raw`(^|\s)((?:[àa]s\s+)?)(\d{1,2})(?:h(\d{2})?|:(\d{2}))${END}`, 'giu')
// "das 15h às 16h30", "10-11h": a primeira hora pode vir sem o h, a segunda não.
const CLOCK = String.raw`(\d{1,2})(?:h(\d{2})?|:(\d{2}))`
const RANGE_RE = new RegExp(
  String.raw`(^|\s)(?:das\s+|de\s+|[àa]s\s+)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))?\s*(?:-|–|[àa]s|at[ée])\s*(?:[àa]s\s+)?${CLOCK}${END}`,
  'giu',
)
const DATE_RE = new RegExp(
  String.raw`(^|\s)(?:dia\s+(\d{1,2})(?:\/(\d{1,2}))?|(\d{1,2})\/(\d{1,2}))${END}`,
  'giu',
)
const PRIORITY_RE = new RegExp(String.raw`(^|\s)!(alta|m[ée]dia|baixa)${END}`, 'giu')
const TAG_RE = new RegExp(String.raw`(^|\s)#([\p{L}\p{N}_-]+)${END}`, 'gu')

const PRIORITIES: Record<string, CapturePriority> = { alta: 'high', media: 'medium', baixa: 'low' }

type Span = { start: number; end: number }

function matchWorkspace(tag: string, workspaces: CaptureWorkspace[]): CaptureWorkspace | undefined {
  const t = normalize(tag).replace(/[-_]/g, ' ')
  if (t.length < 2) return undefined
  const names = workspaces.map((w) => ({ w, name: normalize(w.name) }))
  return (
    names.find(({ name }) => name === t || name.replace(/\s+/g, '') === t.replace(/\s+/g, ''))?.w ??
    names.find(({ name }) => name.startsWith(t))?.w ??
    names.find(({ name }) => name.split(/\s+/).some((word) => word.startsWith(t)))?.w
  )
}

function dayFrom(word: string, today: string): string | undefined {
  const w = normalize(word)
  for (const [re, target] of DAY_WORDS) {
    if (!re.test(w)) continue
    if (target === 'today') return today
    if (target === 'tomorrow') return addDays(today, 1)
    // Próxima ocorrência contando hoje.
    return addDays(today, (target - weekdayOf(today) + 7) % 7)
  }
  return undefined
}

/** "09:30", ou nada quando a hora não existe. */
function clock(hours: string | undefined, minutes = '0'): string | undefined {
  const [h, m] = [Number(hours), Number(minutes)]
  return h > 23 || m > 59 ? undefined : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** O próximo dia 14, ou 14/1, contando hoje. Dia que não existe (31/2) não vale. */
function nextDate(day: number, month: number | undefined, today: string): string | undefined {
  const [y, m] = today.split('-').map(Number) as [number, number]
  // Sem mês, até quatro meses à frente acham um que tenha dia 31.
  const tries = month ? [0, 1].map((n) => [y + n, month - 1]) : [0, 1, 2, 3].map((n) => [y, m - 1 + n])
  for (const [year, index] of tries as Array<[number, number]>) {
    const date = new Date(Date.UTC(year, index, day))
    const key = date.toISOString().slice(0, 10)
    if (date.getUTCDate() === day && (!month || date.getUTCMonth() === index) && key >= today) return key
  }
  return undefined
}

export function parseCapture(
  text: string,
  { today, workspaces, ignore = [], event = false }: ParseOptions,
): ParsedCapture {
  const skip = new Set(ignore)
  const ignored = (field: CaptureField, key: string) => skip.has(field) || skip.has(key)
  const spans: Span[] = []
  const result: ParsedCapture = { title: '' }

  // Cada regex acha o primeiro trecho válido que o usuário não desfez.
  function scan(re: RegExp, accept: (m: RegExpExecArray, span: Span) => boolean) {
    re.lastIndex = 0
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const start = m.index + (m[1]?.length ?? 0)
      const span = { start, end: m.index + m[0].length }
      if (spans.some((s) => span.start < s.end && s.start < span.end)) continue
      if (accept(m, span)) {
        spans.push(span)
        return
      }
    }
  }

  scan(TAG_RE, (m) => {
    const token = `#${m[2]}`
    const key = `workspace:${normalize(token)}`
    const workspace = matchWorkspace(m[2] ?? '', workspaces)
    if (!workspace || ignored('workspace', key)) return false
    result.workspace = { id: workspace.id, name: workspace.name, token, key }
    return true
  })

  scan(PRIORITY_RE, (m) => {
    const token = `!${m[2]}`
    const key = `priority:${normalize(token)}`
    if (ignored('priority', key)) return false
    result.priority = { value: PRIORITIES[normalize(m[2] ?? '')] ?? 'medium', token, key }
    return true
  })

  if (event)
    scan(RANGE_RE, (m) => {
      const from = clock(m[2], m[3] ?? m[4])
      const until = clock(m[5], m[6] ?? m[7])
      const token = m[0].trim()
      const key = `time:${normalize(token)}`
      if (!from || !until || from === until || ignored('time', key)) return false
      result.time = { value: from, token, key }
      result.until = { value: until, token, key }
      return true
    })

  if (!result.time)
    scan(TIME_RE, (m) => {
      const value = clock(m[3], m[4] ?? m[5])
      const token = m[0].trim()
      const key = `time:${normalize(token)}`
      if (!value || ignored('time', key)) return false
      result.time = { value, token, key }
      return true
    })

  if (event)
    scan(DATE_RE, (m) => {
      const token = m[0].trim()
      const key = `day:${normalize(token)}`
      const month = m[3] ?? m[5]
      const value = nextDate(Number(m[2] ?? m[4]), month ? Number(month) : undefined, today)
      if (!value || ignored('day', key)) return false
      result.day = { value, token, key }
      return true
    })

  if (!result.day)
    scan(DAY_RE, (m) => {
      const token = m[2] ?? ''
      const key = `day:${normalize(token)}`
      const value = dayFrom(token, today)
      if (!value || ignored('day', key)) return false
      result.day = { value, token, key }
      return true
    })

  if (result.time && !result.day) {
    result.day = { value: today, token: '', key: 'day:', implicit: true }
  }

  // Título: o texto sem os trechos lidos.
  let title = ''
  let cursor = 0
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    title += `${text.slice(cursor, span.start)} `
    cursor = span.end
  }
  title += text.slice(cursor)
  result.title = title.replace(/\s+/g, ' ').trim()
  return result
}
