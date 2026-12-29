import { normalize } from '@/lib/parse-capture'

import { type Lesson } from './types'

export const MAX_LESSONS = 500
const MAX_TITLE = 200
const MAX_MODULE = 120

export type ParsedLesson = Pick<Lesson, 'module' | 'title'>

const BULLET = /^(?:[-*•–—▪◦·]|\[[ xX]?\]|☐|☑|✓)\s+/
/** "1. ", "01 - ", "3) ". Sem pontuação fica: "3 formas de estudar" é o nome da aula. */
const NUMBER = /^\d{1,3}\s*[.)\-–:]\s+(?=\S)/
/** "1.2 " ou "1.2. ": numeração com nível. */
const LEVELS = /^(\d{1,3}(?:\.\d{1,3})+)\.?\s+(?=\S)/
const TIME = String.raw`(?:\d{1,2}:)?\d{1,3}:\d{2}|\d{1,3}\s*(?:h|min|minutos?|m)(?:\s*\d{1,2}\s*(?:min|m)?)?`
const ONLY_TIME = new RegExp(`^[([]?\\s*(?:${TIME})\\s*[)\\]]?$`, 'i')
/** Duração no fim, como as listas de vídeo trazem: "(12:30)", " • 8 min", "   05:12". */
const TIME_AT_END = new RegExp(
  `(?:\\s*[([]\\s*(?:${TIME})\\s*[)\\]]|\\s+[-–—•·|]\\s*(?:${TIME})|(?:\\t|\\s{2,})(?:${TIME}))\\s*$`,
  'i',
)
const HASH = /^#{1,6}\s*(?=\S)/
const KEYWORD =
  /^(?:m[oó]dulo|unidade|cap[ií]tulo|se[cç][aã]o|parte|semana|bloco|t[oó]pico)\s+(?:\d+|[ivxlc]+)\b/i

type Line = { title: string; indent: number; number: string | null; header: boolean; gap: boolean }

const widthOf = (space: string) => [...space].reduce((sum, c) => sum + (c === '\t' ? 4 : 1), 0)

function clean(text: string): { title: string; number: string | null } {
  let title = text.trim().replace(BULLET, '')
  const levels = LEVELS.exec(title)
  const plain = levels ? null : NUMBER.exec(title)
  const number = levels ? (levels[1] as string) : plain ? String(parseInt(title, 10)) : null
  title = title.slice((levels ?? plain)?.[0].length ?? 0).trim()
  return { title: title.replace(TIME_AT_END, '').trim() || title, number }
}

/**
 * Lista colada → aulas com o módulo de cada uma. Uma linha é título de módulo quando:
 * 1. começa com "#" (se houver algum, só esses valem);
 * 2. termina com ":" ou começa com "Módulo 2", "Capítulo 3"…;
 * 3. a linha de baixo está recuada ou numerada dentro dela ("1" e "1.1");
 * 4. sem nada disso, quando linhas em branco separam grupos que começam por um título.
 * Título sem nenhuma aula embaixo vira aula: um livro só com "Capítulo 1, 2, 3" funciona.
 */
export function parseLessons(text: string): ParsedLesson[] {
  const lines: Line[] = []
  let gap = false
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const body = raw.trim()
    if (!body) {
      gap = lines.length > 0
      continue
    }
    if (ONLY_TIME.test(body)) continue
    const hash = HASH.test(body)
    const { title, number } = hash ? { title: body.replace(HASH, ''), number: null } : clean(body)
    if (!title) continue
    const indent = widthOf(/^\s*/.exec(raw)?.[0] ?? '')
    lines.push({ title, indent, number, header: hash, gap })
    gap = false
  }

  if (!lines.some((line) => line.header)) {
    lines.forEach((line, i) => {
      const next = lines[i + 1]
      line.header =
        /:$/.test(line.title) ||
        KEYWORD.test(line.title) ||
        (next !== undefined &&
          (next.indent >= line.indent + 2 ||
            (line.number !== null && next.number !== null && next.number.startsWith(`${line.number}.`))))
    })
    if (!lines.some((line) => line.header)) markByParagraph(lines)
    for (const line of lines) if (line.header) line.title = line.title.replace(/\s*:$/, '')
  }

  const out: ParsedLesson[] = []
  let module = ''
  lines.forEach((line, i) => {
    const next = lines[i + 1]
    if (line.header && next && !next.header) module = line.title.slice(0, MAX_MODULE)
    else out.push({ module, title: line.title.slice(0, MAX_TITLE) })
  })
  return out.slice(0, MAX_LESSONS)
}

/** Grupos separados por linha em branco: ou todos têm título e aulas, ou o título fica sozinho em cima. */
function markByParagraph(lines: Line[]) {
  const groups: Line[][] = []
  for (const line of lines) {
    if (line.gap || !groups.length) groups.push([line])
    else groups.at(-1)?.push(line)
  }
  if (groups.length < 2) return
  if (groups.every((group) => group.length > 1)) {
    for (const group of groups) (group[0] as Line).header = true
    return
  }
  const alone = groups.filter((group) => group.length === 1)
  const titled = groups.every((group, i) =>
    group.length === 1 ? (groups[i + 1]?.length ?? 0) > 1 : groups[i - 1]?.length === 1,
  )
  if (titled) for (const group of alone) (group[0] as Line).header = true
}

/** O curso como texto, para editar a lista: volta igual ao passar por parseLessons. */
export function lessonsText(lessons: ParsedLesson[]): string {
  const out: string[] = []
  let module = ''
  for (const lesson of lessons) {
    if (lesson.module !== module) {
      if (out.length) out.push('')
      out.push(`# ${lesson.module || 'Outras aulas'}`)
      module = lesson.module
    }
    out.push(lesson.title)
  }
  return out.join('\n')
}

/** Junta os itens sem par pelo último item com par que vem antes deles. */
function byPlace<T>(items: T[], pairOf: (item: T) => string | undefined): Map<string, T[]> {
  const out = new Map<string, T[]>()
  let place = ''
  for (const item of items) {
    const pair = pairOf(item)
    if (pair) place = pair
    else out.set(place, [...(out.get(place) ?? []), item])
  }
  return out
}

/**
 * A lista editada, mantendo o que já foi feito. Uma aula é a mesma se o nome é o mesmo (no
 * mesmo módulo ou em outro). As que sobram no mesmo lugar do módulo (depois da mesma aula),
 * tantas antigas quantas novas, mudaram de nome: casam na ordem.
 */
export function reconcile(before: Lesson[], after: ParsedLesson[]): Lesson[] {
  const left = [...before]
  const found: Array<Lesson | undefined> = after.map(() => undefined)
  const take = (test: (lesson: Lesson) => boolean) => {
    const at = left.findIndex(test)
    return at < 0 ? undefined : left.splice(at, 1)[0]
  }
  const key = (lesson: ParsedLesson) => normalize(lesson.title)
  after.forEach((lesson, i) => {
    found[i] = take((old) => old.module === lesson.module && key(old) === key(lesson))
  })
  after.forEach((lesson, i) => {
    found[i] ??= take((old) => key(old) === key(lesson))
  })
  for (const module of new Set(after.map((lesson) => lesson.module))) {
    const olds = byPlace(
      before.filter((old) => old.module === module),
      (old) => (left.includes(old) ? undefined : old.id),
    )
    const news = byPlace(
      after.flatMap((lesson, i) => (lesson.module === module ? [i] : [])),
      (i) => found[i]?.id,
    )
    for (const [place, indexes] of news) {
      const same = olds.get(place)
      if (same?.length === indexes.length) indexes.forEach((i, n) => (found[i] = same[n]))
    }
  }
  return after.map((lesson, i) => ({
    ...(found[i] ?? { id: crypto.randomUUID(), done_at: null }),
    module: lesson.module,
    title: lesson.title,
  }))
}
