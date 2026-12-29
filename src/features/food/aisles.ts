import { type Aisle, AISLE_WORDS, GROUP_WORDS, NO_COUNT } from './data/aisles'
import { type Group } from './types'
import { stem } from './words'

const matcher = (list: string) => new RegExp(`(?:${list})(?= |$)`)
const RULES = AISLE_WORDS.map(([aisle, start, anywhere]) => ({
  aisle,
  start: new RegExp(`^${matcher(start).source}`),
  anywhere: anywhere ? new RegExp(`(?:^| )${matcher(anywhere).source}`) : null,
}))

/** Corredor de um item pelo nome; o da categoria só vale se nenhuma palavra bater. */
export function aisleOf(name: string, fallback: Aisle = 'Outros'): Aisle {
  const text = stem(name)
  return RULES.find((r) => r.start.test(text) || r.anywhere?.test(text))?.aisle ?? fallback
}

const SEASONING = new Set(NO_COUNT.split('|').map(stem))
/** Tempero e água: não deixam a conta incompleta. */
export const isSeasoning = (name: string) => SEASONING.has(stem(name))
/** O que sai da torneira não vai para a lista. */
export const isFree = (name: string) => ['agua', 'gelo'].includes(stem(name))

const GROUPS = GROUP_WORDS.map(
  ([group, list]) => [group, new RegExp(`(?:^| )${matcher(list).source}`)] as const,
)
/** O grupo de um alimento que não está na tabela, pelo nome e, sem palavra conhecida, pelo corredor. */
export function groupOf(name: string, aisle: Aisle = aisleOf(name)): Group {
  const text = stem(name)
  const known = GROUPS.find(([, words]) => words.test(text))?.[0]
  if (known) return known
  if (aisle === 'Hortifruti') return 'veg'
  if (aisle === 'Frios e carnes') return 'meat'
  return aisle === 'Padaria' ? 'grain' : 'other'
}
