import { dueDay, isLate, type Task } from '@/features/tasks'
import { daysBetween, localDateKey, localTime, shortDate, weekdayName } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { type Block, blocksOf, isOnlyLink } from './blocks'
import { type Note } from './types'

export type Clock = { now: Date; today: string; timeZone: string }

/** A tarefa de um item: `null` se ela não existe mais, `undefined` se ainda não dá para saber. */
export type FindTask = (id: string) => Task | null | undefined

export type Item = Block & {
  done: boolean
  task: Task | null
  /** Existe só na nota: não aparece em Tarefas. */
  only: boolean
}

/** Os itens de marcar de uma nota. Se o item é uma tarefa, a marca é a dela. */
export function itemsOf(note: Pick<Note, 'id' | 'content'>, find: FindTask): Item[] {
  return blocksOf(note)
    .filter((block) => block.kind === 'item' && block.text)
    .map((block) => ({ ...block, ...stateOf(block, find) }))
}

export function stateOf(block: Block, find: FindTask): Pick<Item, 'done' | 'task' | 'only'> {
  const found = block.taskId ? find(block.taskId) : null
  if (found) return { done: Boolean(found.completed_at), task: found, only: false }
  return { done: block.done ?? false, task: null, only: found === null }
}

export const isLoose = (item: Item) => item.only && !item.done

const RECENT_DAYS = 30
const editedDay = (note: Note, timeZone: string) => localDateKey(new Date(note.updated_at), timeZone)

/** Notas mexidas nos últimos 30 dias com item em aberto que não está em Tarefas. */
export function looseNotes(
  notes: Note[],
  find: FindTask,
  { today, timeZone }: Clock,
): { note: Note; items: Item[]; loose: Item[] }[] {
  return notes
    .filter((note) => daysBetween(editedDay(note, timeZone), today) <= RECENT_DAYS)
    .map((note) => {
      const items = itemsOf(note, find).filter((item) => item.only)
      return { note, items, loose: items.filter(isLoose) }
    })
    .filter(({ loose }) => loose.length)
}

/** A mexida por último vem primeiro. */
export const byRecent = (a: Note, b: Note) =>
  b.updated_at.localeCompare(a.updated_at) || b.created_at.localeCompare(a.created_at)

export const isBlank = (note: Pick<Note, 'title' | 'content'>) => !note.title.trim() && !note.content.trim()

/** Nota sem nada da pessoa ainda: em branco ou só com a ligação que a tela de um projeto pôs nela. */
export const isUntouched = (note: Pick<Note, 'title' | 'content'>) =>
  !note.title.trim() && isOnlyLink(note.content)

export type WallFilter =
  { kind: 'all' } | { kind: 'favorites' } | { kind: 'folder'; id: string } | { kind: 'tag'; tag: string }

export const passes = (note: Note, filter: WallFilter): boolean =>
  filter.kind === 'all' ||
  (filter.kind === 'favorites'
    ? note.favorite
    : filter.kind === 'folder'
      ? note.folder_id === filter.id
      : note.tags.includes(filter.tag))

/** O que se procura: `#ata` olha só as etiquetas; o resto olha título, texto e etiquetas. */
export function finds(note: Note, query: string): boolean {
  const wanted = normalize(query.trim())
  if (!wanted) return true
  if (wanted.startsWith('#')) return note.tags.some((tag) => normalize(tag).startsWith(wanted.slice(1)))
  const text = blocksOf(note).map((block) => block.text)
  return normalize([note.title, ...text, ...note.tags].join('\n')).includes(wanted)
}

/** O pedaço de texto dividido em volta do que foi procurado. */
export function splitHit(text: string, query: string): [string, string, string] {
  const wanted = normalize(query.trim())
  if (!wanted || wanted.startsWith('#')) return [text, '', '']
  // A busca ignora acento: a posição é contada letra a letra no texto original.
  let plain = ''
  const starts: number[] = []
  let at = 0
  for (const char of text) {
    const bare = normalize(char)
    for (let i = 0; i < bare.length; i += 1) starts.push(at)
    plain += bare
    at += char.length
  }
  const found = plain.indexOf(wanted)
  if (found < 0) return [text, '', '']
  const from = starts[found] ?? 0
  const to = starts[found + wanted.length] ?? text.length
  return [text.slice(0, from), text.slice(from, to), text.slice(to)]
}

/** Os pedaços que cabem na folha. Na busca, começa pelo trecho encontrado. */
export function previewOf(note: Note, query: string, max: number): Block[] {
  const blocks = blocksOf(note)
  const hit = query.trim() ? blocks.findIndex((block) => splitHit(block.text, query)[1]) : 0
  const from = Math.max(0, hit)
  return blocks.slice(from, from + max)
}

/** Quando foi mexida: "agora", "há 12 min", "há 3 h", "ontem", "segunda", "15 dez". */
export function editedText(note: Pick<Note, 'updated_at'>, { now, today, timeZone }: Clock): string {
  const at = new Date(note.updated_at)
  const day = localDateKey(at, timeZone)
  const days = daysBetween(day, today)
  if (days <= 0) {
    const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
    if (minutes < 1) return 'agora'
    return minutes < 60 ? `há ${minutes} min` : `há ${Math.floor(minutes / 60)} h`
  }
  if (days === 1) return 'ontem'
  if (days < 7) return weekdayName(day).toLocaleLowerCase('pt-BR')
  return shortDate(day, Number(today.slice(0, 4)))
}

export type DueLook = { text: string; tone: 'plain' | 'today' | 'late' | 'none' | 'done' }

/** O prazo da tarefa ao lado do item: "sexta", "Quando?", "feita", "! ontem". */
export function dueLook(task: Task, { now, today, timeZone }: Clock): DueLook {
  if (task.completed_at) return { text: 'feita', tone: 'done' }
  const day = dueDay(task, timeZone)
  if (!day || !task.due_at) return { text: 'Quando?', tone: 'none' }
  const text = dayText(day, today) + (task.has_time ? ` ${localTime(new Date(task.due_at), timeZone)}` : '')
  if (isLate(task, now, timeZone)) return { text: `! ${text}`, tone: 'late' }
  return { text, tone: day === today ? 'today' : 'plain' }
}

/** "hoje", "amanhã", "ontem", "sexta" ou "4 jan". */
export function dayText(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  if (days === -1) return 'ontem'
  if (days > 1 && days < 7) return weekdayName(day).toLocaleLowerCase('pt-BR')
  return shortDate(day, Number(today.slice(0, 4)))
}

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const nameOf = (note: Pick<Note, 'title'>) => note.title.trim() || 'Sem título'
export const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
