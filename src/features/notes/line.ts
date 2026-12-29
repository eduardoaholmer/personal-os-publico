import { inline, readBlocks } from './blocks'

/** O primeiro parágrafo da nota: em que linhas do Markdown está e o texto cru dele. */
function opening(markdown: string): { from: number; to: number; raw: string } | null {
  const [first, ...rest] = readBlocks(markdown)
  if (first?.kind !== 'text') return null
  const lines = markdown.split('\n')
  const starts = new Set(rest.map((block) => block.line))
  let to = first.line + 1
  while (to < lines.length && lines[to]?.trim() && !starts.has(to)) to += 1
  return { from: first.line, to, raw: lines.slice(first.line, to).join(' ') }
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim()
/** O texto cru só com os escapes desfeitos: se é igual ao que se lê, não há formatação nem link. */
const literal = (raw: string) =>
  flat(
    raw
      .replace(/\\([\\`*_{}[\]()#+\-.!~>|<])/g, '$1')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&'),
  )

/** Escreve um texto comum como o editor escreveria: nada nele vira marca do Markdown. */
const escaped = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([\\`*_[\]~])/g, '\\$1')
    .replace(/^(#{1,6}|[-+])(?=\s|$)/, '\\$1')
    .replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2')
    .replace(/^-(?=-)/, '\\-')

/**
 * A primeira linha da nota, para ler e escrever fora da página dela. Com formatação ou link, `plain` é
 * falso: mexer nela aqui perderia isso.
 */
export function noteLine(markdown: string): { text: string; plain: boolean } {
  const paragraph = opening(markdown)
  if (!paragraph) return { text: '', plain: true }
  const text = inline(paragraph.raw)
  return { text, plain: text === literal(paragraph.raw) }
}

/** Troca só a primeira linha. O resto da nota fica como está. */
export function withLine(markdown: string, text: string): string {
  const paragraph = opening(markdown)
  const lines = markdown.split('\n')
  const rest = (paragraph ? [...lines.slice(0, paragraph.from), ...lines.slice(paragraph.to)] : lines)
    .join('\n')
    .replace(/^\n+/, '')
  return [escaped(flat(text)), rest].filter(Boolean).join('\n\n')
}
