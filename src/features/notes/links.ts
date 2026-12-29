import { type LinkRef, type LinkType } from './types'

/** Esquema do link no Markdown ↔ tipo do vínculo. */
const SCHEMES: Record<string, LinkType> = {
  tarefa: 'task',
  projeto: 'project',
  nota: 'note',
  curso: 'course',
}
const SCHEME_OF: Record<LinkType, string> = {
  task: 'tarefa',
  project: 'projeto',
  note: 'nota',
  course: 'curso',
}
export const LINK_PROTOCOLS = Object.keys(SCHEMES)

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const HREF_RE = new RegExp(`^(${LINK_PROTOCOLS.join('|')}):(${UUID})$`, 'i')
const MD_LINK_RE = new RegExp(`\\]\\((${LINK_PROTOCOLS.join('|')}):(${UUID})\\)`, 'gi')

export function linkHref(type: LinkType, id: string): string {
  return `${SCHEME_OF[type]}:${id}`
}

export function parseHref(href: string | null | undefined): LinkRef | null {
  const match = href ? HREF_RE.exec(href) : null
  if (!match) return null
  return {
    type: SCHEMES[(match[1] as string).toLowerCase()] as LinkType,
    id: (match[2] as string).toLowerCase(),
  }
}

/** Vínculos escritos no Markdown, sem repetição, na ordem em que aparecem. */
export function extractLinks(markdown: string): LinkRef[] {
  const seen = new Set<string>()
  const out: LinkRef[] = []
  for (const match of markdown.matchAll(MD_LINK_RE)) {
    const ref = {
      type: SCHEMES[(match[1] as string).toLowerCase()] as LinkType,
      id: (match[2] as string).toLowerCase(),
    }
    const key = `${ref.type}:${ref.id}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(ref)
    }
  }
  return out
}

/** Rota da tela de um item vinculado. */
export function routeOf({ type, id }: LinkRef): string {
  if (type === 'task') return `/tarefas?tarefa=${id}`
  if (type === 'project') return `/projetos/${id}`
  if (type === 'course') return `/estudos?curso=${id}`
  return `/anotacoes/${id}`
}
