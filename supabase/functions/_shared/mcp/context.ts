import { addDays, localDateKey, localTime } from '../../../../src/lib/dates.ts'
import { normalize } from '../../../../src/lib/text.ts'
import { type Db } from './db.ts'
import { isId, Refusal } from './fields.ts'

export type Named = { id: string; name: string }
export type Project = Named & {
  workspace_id: string
  description: string
  status: string
  stack: string[]
  links: Array<{ label?: string; title?: string; url?: string }>
}

type Profile = { timezone: string; week_start: number }

/** Acha pelo id ou pelo nome, como a pessoa falaria: sem acento e, se só um servir, pela metade. */
export function pick<T extends Named>(items: T[], ref: string, what: string): T {
  if (isId(ref)) {
    const found = items.find((item) => item.id === ref.toLowerCase())
    if (found) return found
  }
  const wanted = normalize(ref)
  const same = items.filter((item) => normalize(item.name) === wanted)
  const near = same.length ? same : items.filter((item) => normalize(item.name).includes(wanted))
  if (near.length === 1) return near[0] as T
  const names = (near.length ? near : items).slice(0, 20).map((item) => item.name)
  throw new Refusal(
    near.length
      ? `Mais de um nome serve para "${ref}" (${what}): ${names.join(', ')}. Diga qual.`
      : `Não achei "${ref}" (${what}).${names.length ? ` Existem: ${names.join(', ')}.` : ' Ainda não há nenhum.'}`,
  )
}

export async function createContext(db: Db, now: Date, appUrl: string) {
  const [profile, spaces] = await Promise.all([
    db.profile<Profile>('timezone,week_start'),
    db.select<Named>('workspaces', 'id,name', { archived_at: 'is.null' }, { order: 'position' }),
  ])
  const timeZone = profile?.timezone ?? 'America/Sao_Paulo'
  const today = localDateKey(now, timeZone)

  const projects = () =>
    db.select<Project>(
      'projects',
      'id,name,workspace_id,description,status,stack,links',
      { archived_at: 'is.null', workspace_id: inSpaces() },
      { order: 'position' },
    )
  const inSpaces = (ref?: string) =>
    ref === undefined ? `in.(${spaces.map((s) => s.id).join(',')})` : `eq.${pick(spaces, ref, 'espaço').id}`

  return {
    db,
    now,
    today,
    timeZone,
    weekStart: profile?.week_start ?? 1,
    /** Filtro de espaço: o pedido ou todos os que não estão arquivados. */
    inSpaces,
    spaceName: (id: string) => spaces.find((s) => s.id === id)?.name,
    /** Onde guardar: o espaço pedido ou o primeiro da lista, como na captura rápida. */
    target(ref?: string): Named {
      if (ref !== undefined) return pick(spaces, ref, 'espaço')
      const [first] = spaces
      if (!first) throw new Refusal('Ainda não há nenhum espaço. Peça à pessoa para abrir o app e criar um.')
      return first
    },
    projects,
    project: async (ref: string) => pick(await projects(), ref, 'projeto'),
    dayOf: (iso: string) => localDateKey(new Date(iso), timeZone),
    timeOf: (iso: string) => localTime(new Date(iso), timeZone),
    week: (day: string, start = profile?.week_start ?? 1) =>
      addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() - start + 7) % 7)),
    link: (path: string) => `${appUrl}${path}`,
  }
}
export type Context = Awaited<ReturnType<typeof createContext>>

type Tidy = Record<string, unknown>

/** Tira o que está vazio: menos texto para o Claude ler. */
export const tidy = (fields: Tidy): Tidy =>
  Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        value !== '' &&
        value !== false &&
        !(Array.isArray(value) && value.length === 0),
    ),
  )

export const cut = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max).trimEnd()}…` : value

/** As palavras da busca, só com letras e números. */
export function searchWords(query: string): string[] {
  const words = normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1)
    .slice(0, 6)
  if (!words.length) throw new Refusal('A busca precisa de uma palavra com pelo menos duas letras.')
  return words
}
