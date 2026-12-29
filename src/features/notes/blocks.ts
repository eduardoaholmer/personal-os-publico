import { linkHref, parseHref } from './links'
import { type LinkRef } from './types'

/** Um pedaço da nota, do jeito que a folha do mural o mostra. */
export type Block = {
  kind: 'heading' | 'bullet' | 'item' | 'quote' | 'code' | 'text'
  /** Sem as marcas do Markdown. */
  text: string
  /** A linha do Markdown em que começa. */
  line: number
  /** Só nos itens: o que está marcado no texto. Se o item é uma tarefa, quem manda é ela. */
  done?: boolean
  /** Só nos itens: a tarefa que ele é. */
  taskId?: string | null
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/
const QUOTE = /^\s{0,3}>\s?(.*)$/
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/
/** O começo com a marca, a marca e o texto do item. */
const ITEM = /^(\s*[-*+]\s+\[)([ xX])(\](?:\s+|$))(.*)$/

/** Rótulo de link: aceita `\[` e um par de colchetes dentro. */
const LABEL = String.raw`(?:\\.|[^[\]\\]|\[[^[\]]*\])*`
const LINK = new RegExp(String.raw`\[(${LABEL})\]\(([^()\s]+)(?:\s+"[^"]*")?\)`)
const LINKS = new RegExp(LINK, 'g')
const LEADING_LINK = new RegExp(`^${LINK.source}`)
const ADDRESS = /https?:\/\/\S/

const ESCAPED = /\\([\\`*_{}[\]()#+\-.!~>|<])/g
/** Letra escapada guardada numa faixa que ninguém digita, para não ser lida como marca. */
const HIDE = 0xe000
const HIDDEN = /[\ue000-\ue07f]/g
const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
  '&amp;': '&',
}

/** Um trecho de Markdown como se lê: sem negrito, links nem escapes. */
export function inline(markdown: string): string {
  return markdown
    .replace(ESCAPED, (_, char: string) => String.fromCharCode(HIDE + char.charCodeAt(0)))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(LINKS, '$1')
    .replace(/[*~`]+/g, '')
    .replace(/(^|[^\p{L}\p{N}])_+/gu, '$1')
    .replace(/_+(?=[^\p{L}\p{N}]|$)/gu, '')
    .replace(HIDDEN, (char) => String.fromCharCode(char.charCodeAt(0) - HIDE))
    .replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A tarefa que o item é: o link de tarefa que vem antes de qualquer texto solto. Citar uma tarefa no
 * meio da frase não faz do item a tarefa.
 */
function ownerOf(raw: string): string | null {
  let rest = raw
  for (;;) {
    rest = rest.replace(/^[\s*_~]+/, '')
    const link = LEADING_LINK.exec(rest)
    if (!link) return null
    const ref = parseHref(link[2])
    if (ref?.type === 'task') return ref.id
    rest = rest.slice(link[0].length)
  }
}

export function readBlocks(markdown: string): Block[] {
  const blocks: Block[] = []
  let code: { fence: string; lines: string[]; line: number } | null = null
  /** O parágrafo ou item que a linha seguinte, sem espaço no meio, continua. */
  let open: { block: Block; raw: string } | null = null
  const close = () => {
    if (open) open.block.text = inline(open.raw)
    open = null
  }
  const push = (block: Omit<Block, 'text' | 'line'>, raw: string, line: number) => {
    close()
    const added: Block = { ...block, text: '', line }
    blocks.push(added)
    open = { block: added, raw }
  }
  const endCode = () => {
    if (code) blocks.push({ kind: 'code', text: code.lines.join('\n'), line: code.line })
    code = null
  }

  markdown.split('\n').forEach((text, line) => {
    const fence = FENCE.exec(text)?.[1]
    if (code) {
      if (fence?.startsWith(code.fence)) endCode()
      else code.lines.push(text)
      return
    }
    if (fence) {
      close()
      code = { fence, lines: [], line }
      return
    }
    if (!text.trim() || RULE.test(text)) return close()
    const heading = HEADING.exec(text)
    if (heading) {
      push({ kind: 'heading' }, heading[1] ?? '', line)
      return close()
    }
    const item = ITEM.exec(text)
    if (item) {
      const raw = item[4] ?? ''
      return push({ kind: 'item', done: item[2] !== ' ', taskId: ownerOf(raw) }, raw, line)
    }
    const bullet = BULLET.exec(text)
    if (bullet) return push({ kind: 'bullet' }, bullet[1] ?? '', line)
    const quote = QUOTE.exec(text)
    if (quote) {
      if (open?.block.kind === 'quote') open.raw += ` ${quote[1] ?? ''}`
      else push({ kind: 'quote' }, quote[1] ?? '', line)
      return
    }
    if (open) open.raw += ` ${text.trim()}`
    else push({ kind: 'text' }, text, line)
  })
  close()
  endCode()
  return blocks.filter((block) => block.text || block.kind === 'item')
}

const cache = new Map<string, { content: string; blocks: Block[] }>()

/** Os pedaços de uma nota, lidos uma vez por versão do texto. */
export function blocksOf(note: { id: string; content: string }): Block[] {
  const known = cache.get(note.id)
  if (known?.content === note.content) return known.blocks
  const blocks = readBlocks(note.content)
  cache.set(note.id, { content: note.content, blocks })
  return blocks
}

/** Texto corrido de um Markdown, para prévia e busca. */
export const plainText = (markdown: string): string =>
  readBlocks(markdown)
    .filter((block) => block.kind !== 'code')
    .map((block) => block.text)
    .join(' ')
    .trim()

// ---------- Itens que viram tarefa ----------

const mapLine = (markdown: string, line: number, change: (text: string) => string) =>
  markdown
    .split('\n')
    .map((text, i) => (i === line ? change(text) : text))
    .join('\n')

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0
const withoutEscapes = (text: string) => text.replace(/\\./g, '')
/** Cortar a frase no meio de um negrito deixaria as marcas soltas. */
const halfMarked = (label: string) =>
  [/\*\*/g, /__/g, /~~/g, /`/g].some((mark) => count(withoutEscapes(label), mark) % 2 === 1)
const safeLabel = (label: string) => {
  const plain = withoutEscapes(label)
  return count(plain, /\[/g) === count(plain, /\]/g)
    ? label
    : label.replace(/(^|[^\\])([[\]])/g, String.raw`$1\$2`)
}

/** O trecho que vira a tarefa: o primeiro texto do item que ainda não é link. */
function freeText(raw: string): { from: number; to: number } | null {
  let from = 0
  for (;;) {
    from += /^\s*/.exec(raw.slice(from))?.[0].length ?? 0
    const link = LEADING_LINK.exec(raw.slice(from))
    if (!link) break
    from += link[0].length
  }
  const rest = raw.slice(from)
  const stops = [rest.search(LINK), rest.search(ADDRESS)].filter((at) => at >= 0)
  const label = rest.slice(0, stops.length ? Math.min(...stops) : undefined).trimEnd()
  return inline(label) ? { from, to: from + label.length } : null
}

function linkRaw(raw: string, taskId: string): string {
  const free = freeText(raw)
  if (!free) return `[${safeLabel(inline(raw))}](tarefa:${taskId})`
  const label = raw.slice(free.from, free.to)
  if (halfMarked(label)) return linkRaw(raw.replace(/\*\*|__|~~|`/g, ''), taskId)
  return `${raw.slice(0, free.from)}[${safeLabel(label)}](tarefa:${taskId})${raw.slice(free.to)}`
}

/** O item daquela linha passa a ser a tarefa. O texto e os outros links continuam. */
export const linkItem = (markdown: string, line: number, taskId: string): string =>
  mapLine(markdown, line, (text) => {
    const item = ITEM.exec(text)
    return item ? `${item[1]}${item[2]}${item[3]}${linkRaw(item[4] ?? '', taskId)}` : text
  })

const ONLY_LINK = new RegExp(String.raw`^\s*(?:\[${LABEL}\]\(([^()\s]+)\))?\s*$`)
/** Em branco, ou só um link para um item do app. */
export function isOnlyLink(markdown: string): boolean {
  const found = ONLY_LINK.exec(markdown)
  return found !== null && (!found[1] || parseHref(found[1]) !== null)
}

/** Sai o link para um item e fica o texto. */
export const unlink = (markdown: string, { type, id }: LinkRef): string =>
  markdown.replace(new RegExp(String.raw`\[(${LABEL})\]\(${linkHref(type, id)}\)`, 'gi'), '$1')

/** O link para um item, sozinho na primeira linha: é o marcador que outra tela pôs, não o texto. */
export const withoutLead = (markdown: string, { type, id }: LinkRef): string =>
  markdown.replace(
    new RegExp(String.raw`^\s*\[${LABEL}\]\(${linkHref(type, id)}\)[ \t]*(?:\n\s*|$)`, 'i'),
    '',
  )

/** Desfaz `linkItem`. */
export const unlinkTask = (markdown: string, taskId: string): string =>
  unlink(markdown, { type: 'task', id: taskId })

/** O link para um item, como o editor o escreve. */
export const linkTo = ({ type, id }: LinkRef, label: string): string =>
  `[${label.replace(/[[\]\\]/g, '\\$&')}](${linkHref(type, id)})`

/** A marca de cada item que é tarefa acompanha a tarefa. Sem resposta, fica a que está no texto. */
export const mirrorTasks = (markdown: string, isDone: (taskId: string) => boolean | undefined): string => {
  const marks = new Map(
    readBlocks(markdown).flatMap((block) => {
      const done = block.taskId ? isDone(block.taskId) : undefined
      return done === undefined || done === block.done ? [] : [[block.line, done ? 'x' : ' '] as const]
    }),
  )
  if (!marks.size) return markdown
  return markdown
    .split('\n')
    .map((text, line) => {
      const mark = marks.get(line)
      return mark === undefined ? text : text.replace(ITEM, `$1${mark}$3$4`)
    })
    .join('\n')
}

/** O que está marcado no texto, por tarefa. */
export const marksOf = (markdown: string): Map<string, boolean> =>
  new Map(
    readBlocks(markdown).flatMap((block) =>
      block.taskId ? [[block.taskId, block.done ?? false] as const] : [],
    ),
  )

// ---------- A folha em branco ----------

const TITLE_MAX = 300
const LOOSE_ITEM = /^\s*(?:[-*+]\s*)?\[([ xX]?)\]\s*(\S.*)$/
/** Linhas que só fazem sentido juntas: lista, citação e código. */
const isGrouped = (text: string) => ITEM.test(text) || BULLET.test(text) || QUOTE.test(text)

/** O que foi escrito na folha em branco: a primeira linha é o título, cada linha seguinte é um parágrafo. */
export function readSheet(text: string): { title: string; content: string } {
  const lines = text.replace(/\r/g, '').split('\n')
  const start = lines.findIndex((line) => line.trim())
  if (start < 0) return { title: '', content: '' }
  const first = (lines[start] ?? '').trim()
  const titled = !LOOSE_ITEM.test(first) && !isGrouped(first) && !FENCE.test(first)
  const heading = first.replace(/^#+\s*/, '')
  const cut = heading.length > TITLE_MAX ? heading.lastIndexOf(' ', TITLE_MAX) : heading.length
  const title = titled ? heading.slice(0, cut > 0 ? cut : TITLE_MAX) : ''
  const overflow = titled ? heading.slice(title.length).trim() : first
  const out: string[] = []
  let inCode = false
  for (const raw of [...(overflow ? [overflow] : []), ...lines.slice(start + 1)]) {
    const fence = FENCE.test(raw)
    if (inCode || fence) {
      if (fence && !inCode) out.push('')
      out.push(raw)
      if (fence) inCode = !inCode
      if (fence && !inCode) out.push('')
      continue
    }
    const item = LOOSE_ITEM.exec(raw)
    const line = item ? `- [${item[1]?.trim() ? 'x' : ' '}] ${item[2] ?? ''}` : raw.trimEnd()
    const previous = out.at(-1)
    if (previous?.trim() && line.trim() && !(isGrouped(previous) && isGrouped(line))) out.push('')
    out.push(line)
  }
  return {
    title,
    content: out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  }
}
