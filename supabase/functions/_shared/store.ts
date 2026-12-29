import { type Config, type ServerConfig } from './config.ts'
import { fromConnector } from './http.ts'
import { type Conflict, type Mirror } from './reconcile.ts'

export type LinkStatus = 'pending' | 'synced' | 'removing' | 'error' | 'gone'

/** Uma linha de public.calendar_links (só o que as funções usam). */
export type LinkRow = {
  user_id: string
  source_type: 'task' | 'event'
  source_id: string
  status: LinkStatus
  google_calendar_id: string | null
  google_event_id: string | null
  attempts: number
  next_attempt_at: string | null
  error: string | null
  mirror: Mirror | null
  conflict: Conflict | null
  detached_days: string[]
  updated_at: string
}

/** Uma conta para buscar mudanças: desde quando e em quais agendas há itens do app. */
export type PullTarget = { user_id: string; pulled_at: string; calendars: string[] }

export type AccountInfo = {
  email: string
  status: 'ok' | 'revoked'
  refreshToken: string
  timeZone: string
  preferences: Record<string, unknown>
}

export type SyncContext = {
  link: LinkRow
  /** A tarefa ou o evento como está no banco; null se a linha sumiu. */
  source: Record<string, unknown> | null
  wanted: boolean
  time_zone: string
  target_calendar_id: string
}

export type FinishResult =
  | { outcome: 'removed' }
  | {
      outcome: 'synced'
      google_calendar_id: string
      google_event_id: string
      mirror: Mirror
      conflict: Conflict | null
      detached_days: string[]
      /** O que veio do Google e precisa ser gravado no item do app. */
      patch?: Record<string, unknown>
    }
  | { outcome: 'gone' }
  | {
      outcome: 'failed'
      status: 'pending' | 'removing' | 'error'
      error: string
      attempts: number
      next_attempt_at: string | null
    }

export type Store = {
  userFromJwt(jwt: string): Promise<string | null>
  secrets(): Promise<{ stateSecret: string; syncSecret: string }>
  saveAccount(input: {
    userId: string
    email: string
    refreshToken: string
    scopes: string[]
    targetCalendarId: string
  }): Promise<void>
  account(userId: string): Promise<AccountInfo | null>
  markRevoked(userId: string): Promise<void>
  deleteAccount(userId: string): Promise<void>
  dueLinks(limit: number): Promise<LinkRow[]>
  syncContext(userId: string, type: 'task' | 'event', id: string): Promise<SyncContext | null>
  /** Grava o resultado só se o vínculo não mudou desde a leitura. Devolve se gravou. */
  finishLink(link: LinkRow, result: FinishResult): Promise<boolean>
  /** Grava no item do app o que veio do Google, junto com o resultado, se nada mudou desde a leitura. */
  applyRemote(
    link: LinkRow,
    sourceUpdatedAt: string,
    patch: Record<string, unknown>,
    result: FinishResult,
  ): Promise<boolean>
  /** Contas que não buscam mudanças há `minAge` segundos; null = todas. */
  pullTargets(userId: string | null, minAge: number): Promise<PullTarget[]>
  markPulled(userId: string, at: string): Promise<void>
  linksByEvent(userId: string, eventIds: string[]): Promise<LinkRow[]>
  /** Dias mudados sozinhos no Google, pelo id da série no Google. */
  detachedDays(userId: string): Promise<Record<string, string[]>>
}

/** A chave nova (sb_secret_…) vai só no apikey; a service_role antiga (JWT) também no Authorization. */
function serverHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  return headers
}

/** Chama uma função do banco como servidor. */
export function restRpc(fetchFn: typeof fetch, config: ServerConfig) {
  return async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const res = await fetchFn(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: serverHeaders(config.serviceKey),
      body: JSON.stringify(args),
    })
    if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`)
    const text = await res.text()
    return (text ? JSON.parse(text) : null) as T
  }
}

/** Quem é o dono da sessão; null se o token não vale. */
export function userFromJwt(fetchFn: typeof fetch, config: ServerConfig) {
  return async (jwt: string): Promise<string | null> => {
    // O conector do Claude tem a função dele; as do app só atendem o app.
    if (fromConnector(jwt)) return null
    const res = await fetchFn(`${config.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${jwt}` },
    })
    if (!res.ok) return null
    const user = (await res.json()) as { id?: string }
    return user.id ?? null
  }
}

export function createRestStore(fetchFn: typeof fetch, config: Config): Store {
  const rpc = restRpc(fetchFn, config)

  return {
    userFromJwt: userFromJwt(fetchFn, config),

    async secrets() {
      const data = await rpc<{ state_secret: string; sync_secret: string }>('gcal_server_secrets')
      return { stateSecret: data.state_secret, syncSecret: data.sync_secret }
    },

    async saveAccount({ userId, email, refreshToken, scopes, targetCalendarId }) {
      await rpc('gcal_save_account', {
        p_user: userId,
        p_email: email,
        p_refresh_token: refreshToken,
        p_scopes: scopes,
        p_target: targetCalendarId,
      })
    },

    async account(userId) {
      const data = await rpc<{
        email: string
        status: 'ok' | 'revoked'
        refresh_token: string
        time_zone: string
        preferences: Record<string, unknown>
      } | null>('gcal_account', { p_user: userId })
      if (!data) return null
      return {
        email: data.email,
        status: data.status,
        refreshToken: data.refresh_token,
        timeZone: data.time_zone,
        preferences: data.preferences ?? {},
      }
    },

    async markRevoked(userId) {
      await rpc('gcal_mark_revoked', { p_user: userId })
    },

    async deleteAccount(userId) {
      await rpc('gcal_delete_account', { p_user: userId })
    },

    async dueLinks(limit) {
      return (await rpc<LinkRow[] | null>('gcal_due_links', { p_limit: limit })) ?? []
    },

    async syncContext(userId, type, id) {
      return rpc<SyncContext | null>('gcal_sync_context', { p_user: userId, p_type: type, p_id: id })
    },

    async finishLink(link, result) {
      return Boolean(
        await rpc<boolean>('gcal_finish_link', {
          p_user: link.user_id,
          p_type: link.source_type,
          p_id: link.source_id,
          p_expected: link.updated_at,
          p_result: result,
        }),
      )
    },

    async applyRemote(link, sourceUpdatedAt, patch, result) {
      return Boolean(
        await rpc<boolean>('gcal_apply_remote', {
          p_user: link.user_id,
          p_type: link.source_type,
          p_id: link.source_id,
          p_link_expected: link.updated_at,
          p_source_expected: sourceUpdatedAt,
          p_patch: patch,
          p_result: result,
        }),
      )
    },

    async pullTargets(userId, minAge) {
      return (
        (await rpc<PullTarget[] | null>('gcal_pull_targets', { p_user: userId, p_min_age: minAge })) ?? []
      )
    },

    async markPulled(userId, at) {
      await rpc('gcal_mark_pulled', { p_user: userId, p_at: at })
    },

    async linksByEvent(userId, eventIds) {
      return (await rpc<LinkRow[] | null>('gcal_links_by_event', { p_user: userId, p_ids: eventIds })) ?? []
    },

    async detachedDays(userId) {
      return (await rpc<Record<string, string[]> | null>('gcal_detached_days', { p_user: userId })) ?? {}
    },
  }
}
