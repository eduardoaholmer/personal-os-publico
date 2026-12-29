import { daysBetween, localDateKey } from '@/lib/dates'
import { seedOf } from '@/lib/draws'
import { type LinkMedium, mediumOf } from '@/lib/web-links'

import { type SavedLink } from './types'

/** Ler, ver ou ouvir: o que a pessoa escolheu ou, sem escolha, o que o endereço conta. */
export const mediumIn = (link: SavedLink): LinkMedium => link.medium ?? mediumOf(link.url)

export const waitingDays = (link: SavedLink, today: string, timeZone: string) =>
  Math.max(0, daysBetween(localDateKey(new Date(link.created_at), timeZone), today))

const newest = (a: SavedLink, b: SavedLink) =>
  b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id)

/** O que está na banca, do mais novo ao mais antigo. */
export const pileOf = (links: SavedLink[]) =>
  links.filter((l) => l.kind === 'read' && !l.read_at).sort(newest)

export const shortcutsOf = (links: SavedLink[]) =>
  links.filter((l) => l.kind === 'shortcut').sort((a, b) => a.position - b.position || newest(b, a))

/**
 * A ordem das sugestões de um dia: um link antigo, um recente, outro antigo… Num dia começa pelo antigo, no
 * outro pelo recente. O sorteio sai do dia e do id, então dá o mesmo em todos os aparelhos. O que foi
 * guardado hoje fica por último: a sugestão não muda porque chegou mais um.
 */
export function suggestionsOf(pile: SavedLink[], today: string, timeZone: string): SavedLink[] {
  const arrived = pile.filter((l) => waitingDays(l, today, timeZone) === 0)
  const waiting = pile.filter((l) => !arrived.includes(l))
  const draw = (list: SavedLink[]) =>
    list
      .map((link) => ({ link, luck: seedOf(`${today}${link.id}`) }))
      .sort((a, b) => a.luck - b.luck)
      .map(({ link }) => link)
  const half = Math.floor(waiting.length / 2)
  const sides = [draw(waiting.slice(half)), draw(waiting.slice(0, half))]
  if (daysBetween('2026-01-01', today) % 2) sides.reverse()
  const [first = [], second = []] = sides
  const order: SavedLink[] = []
  for (let i = 0; i < Math.max(first.length, second.length); i += 1)
    order.push(...[first[i], second[i]].filter((l) => l !== undefined))
  return [...order, ...draw(arrived)]
}

/** A sugestão de agora, pulando os que a pessoa já passou. */
export const suggestionFrom = (order: SavedLink[], skipped: string[] = []): SavedLink | undefined =>
  order.find((l) => !skipped.includes(l.id)) ?? order[0]

/** Os lidos de cada mês que teve leitura, do mais antigo ao atual; dentro do mês, na ordem da leitura. */
export function shelfOf(links: SavedLink[], timeZone: string) {
  const months: Array<{ month: string; links: SavedLink[] }> = []
  const read = links
    .filter((l) => l.kind === 'read' && l.read_at)
    .sort((a, b) => (a.read_at as string).localeCompare(b.read_at as string))
  for (const link of read) {
    const month = localDateKey(new Date(link.read_at as string), timeZone).slice(0, 7)
    const last = months.at(-1)
    if (last?.month === month) last.links.push(link)
    else months.push({ month, links: [link] })
  }
  return months
}
export type ShelfMonth = ReturnType<typeof shelfOf>[number]

/** O livro que a estante abre sozinha: o último com alguma coisa escrita ou, sem nenhum, o último lido. */
export function openedOn(shelf: ShelfMonth[]): SavedLink | undefined {
  const read = shelf.flatMap((m) => m.links)
  return read.findLast((l) => l.takeaway) ?? read.at(-1)
}

/** A posição do atalho entre os vizinhos: mudar um não mexe nos outros. */
export function positionAt(shortcuts: SavedLink[], id: string, index: number): number {
  const others = shortcuts.filter((l) => l.id !== id)
  const before = others[index - 1]?.position
  const after = others[index]?.position
  if (before === undefined) return (after ?? 0) - 1
  return after === undefined ? before + 1 : (before + after) / 2
}
