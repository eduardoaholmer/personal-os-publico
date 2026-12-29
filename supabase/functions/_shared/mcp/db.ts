import { Refusal } from './fields.ts'

/** Coluna → filtro do PostgREST ("eq.x"). Uma lista repete a coluna, para um intervalo. */
export type Filters = Record<string, string | string[] | undefined>

export type DbConfig = { supabaseUrl: string; publicKey: string }

/** O pedido não tem mais sessão válida: quem chamou responde 401. */
export class SessionOver extends Error {}

const PAGE = 1000

const REASONS: Record<string, string> = {
  '42501': 'O conector não tem permissão para isto. Peça à pessoa para fazer no app.',
  '23514': 'Algum valor não é aceito. Confira os campos.',
  '23503': 'Um dos itens ligados não existe mais.',
}

/**
 * O banco com a conta da própria pessoa: o token dela vai em todo pedido, e quem decide o que aparece
 * são as políticas do banco. A chave do servidor nunca entra aqui.
 */
export function createDb(fetchFn: typeof fetch, config: DbConfig, jwt: string) {
  async function request<T>(
    method: string,
    table: string,
    params: URLSearchParams,
    body?: unknown,
  ): Promise<T> {
    const res = await fetchFn(`${config.supabaseUrl}/rest/v1/${table}?${params}`, {
      method,
      headers: {
        apikey: config.publicKey,
        Authorization: `Bearer ${jwt}`,
        ...(body === undefined
          ? {}
          : { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (res.ok) return (await res.json()) as T
    const { code = '' } = (await res.json().catch(() => ({}))) as { code?: string }
    if (res.status === 401) throw new SessionOver()
    const reason = REASONS[code]
    if (reason) throw new Refusal(reason)
    // Só o que ajuda a achar o defeito; nada do que a pessoa escreveu.
    throw new Error(`${method} ${table}: ${res.status} ${code}`)
  }

  function paramsOf(filters: Filters, more: Record<string, string> = {}) {
    const params = new URLSearchParams(more)
    for (const [column, value] of Object.entries(filters))
      for (const one of Array.isArray(value) ? value : value === undefined ? [] : [value])
        params.append(column, one)
    return params
  }

  /** Tudo o que atende aos filtros, menos a lixeira. */
  async function select<T>(
    table: string,
    columns: string,
    filters: Filters = {},
    { order = 'id', limit = Infinity }: { order?: string; limit?: number } = {},
  ): Promise<T[]> {
    const rows: T[] = []
    while (rows.length < limit) {
      const size = Math.min(PAGE, limit - rows.length)
      const page = await request<T[]>(
        'GET',
        table,
        paramsOf(
          { deleted_at: 'is.null', ...filters },
          {
            select: columns,
            order: /(^|,)id\b/.test(order) ? order : `${order},id`,
            limit: String(size),
            offset: String(rows.length),
          },
        ),
      )
      rows.push(...page)
      if (page.length < size) break
    }
    return rows
  }

  return {
    select,
    async one<T>(table: string, columns: string, id: string): Promise<T | undefined> {
      return (await select<T>(table, columns, { id: `eq.${id}` }, { limit: 1 }))[0]
    },
    /** O perfil é um só e não tem lixeira. */
    async profile<T>(columns: string): Promise<T | undefined> {
      const params = new URLSearchParams({ select: columns, limit: '1' })
      return (await request<T[]>('GET', 'profiles', params))[0]
    },
    async insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
      const [saved] = await request<T[]>('POST', table, new URLSearchParams({ select: '*' }), row)
      return saved as T
    },
    /** Muda o que atende aos filtros e ainda não foi para a lixeira. Devolve o que mudou. */
    update: <T>(table: string, filters: Filters, patch: Record<string, unknown>) =>
      request<T[]>('PATCH', table, paramsOf({ deleted_at: 'is.null', ...filters }, { select: '*' }), patch),
  }
}
export type Db = ReturnType<typeof createDb>

export const anyOf = (ids: string[]) => `in.(${ids.join(',')})`

const VARIANTS: Record<string, string> = {
  a: '[aáàâãäAÁÀÂÃÄ]',
  e: '[eéèêëEÉÈÊË]',
  i: '[iíìîïIÍÌÎÏ]',
  o: '[oóòôõöOÓÒÔÕÖ]',
  u: '[uúùûüUÚÙÛÜ]',
  c: '[cçCÇ]',
  n: '[nñNÑ]',
}

/** Cada palavra em alguma das colunas, com ou sem acento. Só letras e números chegam ao banco. */
export function matching(words: string[], columns: string[]): string {
  const each = words.map((word) => {
    const pattern = [...word].map((char) => VARIANTS[char] ?? char).join('')
    return `or(${columns.map((column) => `${column}.imatch."${pattern}"`).join(',')})`
  })
  return `(${each.join(',')})`
}
