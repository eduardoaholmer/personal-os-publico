import { failure } from './backoff.ts'
import { type Config } from './config.ts'
import { type GoogleClient, type GoogleEventBody, GoogleError, type RawGoogleEvent } from './google.ts'
import { type EventSource, eventToGoogle, googleEventId, type TaskSource, taskToGoogle } from './mapping.ts'
import { exceptionsOf, firstMirror, reconcile } from './reconcile.ts'
import { type FinishResult, type LinkRow, type PullTarget, type Store, type SyncContext } from './store.ts'

export type MirrorDeps = { config: Config; google: GoogleClient; store: Store; now: () => number }
export type Counts = { synced: number; removed: number; gone: number; failed: number; skipped: number }
type Item = { userId: string; type: 'task' | 'event'; id: string }

/** O Google só responde "o que mudou" até umas quatro semanas atrás. */
const MAX_PULL_MS = 20 * 86_400_000
/** Folga entre o relógio daqui e o do Google; repetir uma mudança não tem efeito. */
const OVERLAP_MS = 60_000

const isGone = (error: unknown) =>
  error instanceof GoogleError && (error.status === 404 || error.status === 410)
const isRevoked = (error: unknown) => error instanceof GoogleError && error.reason === 'invalid_grant'

/** Mantém tarefas e eventos do app iguais aos do Google, nos dois sentidos. */
export function createMirror({ config, google, store, now }: MirrorDeps) {
  const appUrl = config.appUrls.find((url) => url.startsWith('https://')) ?? config.appUrls[0] ?? ''

  async function sync(ctx: SyncContext, token: string, instances: RawGoogleEvent[]): Promise<FinishResult> {
    const { link, source, wanted, time_zone: timeZone, target_calendar_id: target } = ctx
    const type = link.source_type
    const eventId = link.google_event_id ?? googleEventId(link.source_id)

    if (link.status === 'removing' || !source || !wanted) {
      try {
        await google.deleteEvent(token, link.google_calendar_id ?? target, eventId)
      } catch (error) {
        if (!isGone(error)) throw error
      }
      return { outcome: 'removed' }
    }

    const done = { outcome: 'synced' as const, google_calendar_id: target, google_event_id: eventId }
    if (!link.google_calendar_id) {
      const body =
        type === 'task'
          ? taskToGoogle(source as TaskSource, timeZone, appUrl)
          : eventToGoogle(source as EventSource, timeZone, appUrl)
      let created: RawGoogleEvent
      try {
        created = await google.insertEvent(token, target, body)
      } catch (error) {
        if (!(error instanceof GoogleError && error.status === 409)) throw error
        const fields: Partial<GoogleEventBody> = { ...body }
        // O id só vale na criação.
        delete fields.id
        created = await google.patchEvent(token, target, eventId, fields)
      }
      const mirror = firstMirror(type, source, created, timeZone)
      return { ...done, mirror, conflict: null, detached_days: [] }
    }

    if (link.google_calendar_id !== target) {
      try {
        await google.moveEvent(token, link.google_calendar_id, eventId, target)
      } catch (error) {
        // Pode já ter sido movido numa tentativa que falhou depois; quem decide é a leitura abaixo.
        if (!isGone(error)) throw error
      }
    }
    try {
      let event = await google.getEvent(token, target, eventId)
      if (event.status === 'cancelled') return { outcome: 'gone' }
      const plan = reconcile({
        type,
        source,
        mirror: link.mirror,
        event,
        previous: link.conflict,
        detached: link.detached_days ?? [],
        exceptions: exceptionsOf(event, instances, timeZone),
        timeZone,
        appUrl,
        now: now(),
      })
      if (Object.keys(plan.body).length > 0) {
        // Sem o status: mandar "confirmed" traria de volta o que foi apagado no Google.
        event = await google.patchEvent(token, target, eventId, plan.body)
        if (event.status === 'cancelled') return { outcome: 'gone' }
      }
      const result = {
        ...done,
        mirror: plan.mirror(event),
        conflict: plan.conflict,
        detached_days: plan.detached,
      }
      return Object.keys(plan.patch).length > 0 ? { ...result, patch: plan.patch } : result
    } catch (error) {
      if (isGone(error)) return { outcome: 'gone' }
      throw error
    }
  }

  async function finish(ctx: SyncContext, result: FinishResult): Promise<void> {
    if (result.outcome === 'synced' && result.patch && ctx.source) {
      const { patch, ...rest } = result
      await store.applyRemote(ctx.link, String(ctx.source.updated_at), patch, rest)
    } else await store.finishLink(ctx.link, result)
  }

  function createTokens() {
    // null = sem conta, revogada ou recusada nesta rodada.
    const tokens = new Map<string, string | null>()
    return async (userId: string): Promise<string | null> => {
      if (tokens.has(userId)) return tokens.get(userId) ?? null
      const account = await store.account(userId)
      let token: string | null = null
      if (account && account.status === 'ok') {
        try {
          token = await google.accessToken(account.refreshToken)
        } catch (error) {
          if (!isRevoked(error)) throw error
          await store.markRevoked(userId)
        }
      }
      tokens.set(userId, token)
      return token
    }
  }

  /** Leva ao Google (e traz de lá) os itens que o app pôs na fila. */
  async function run(items: Item[], tokenFor = createTokens()): Promise<Counts> {
    const counts: Counts = { synced: 0, removed: 0, gone: 0, failed: 0, skipped: 0 }
    for (const item of items) {
      const ctx = await store.syncContext(item.userId, item.type, item.id)
      const link = ctx?.link
      const due = !link?.next_attempt_at || Date.parse(link.next_attempt_at) <= now()
      if (!ctx || !link || (link.status !== 'pending' && link.status !== 'removing') || !due) {
        counts.skipped += 1
        continue
      }
      let result: FinishResult
      try {
        const token = await tokenFor(item.userId)
        if (!token) {
          counts.skipped += 1
          continue
        }
        result = await sync(ctx, token, [])
      } catch (error) {
        console.error('calendar-sync', error instanceof Error ? error.message : error)
        result = failure(link, error, now())
      }
      await finish(ctx, result)
      counts[result.outcome] += 1
    }
    return counts
  }

  /** O vínculo precisa ser olhado de novo depois destas mudanças no Google? */
  function touched(link: LinkRow, master: RawGoogleEvent | undefined, instances: RawGoogleEvent[]): boolean {
    if (link.status === 'removing') return false
    // Apagado no Google: só volta se a pessoa restaurar lá.
    if (link.status === 'gone') return master !== undefined && master.status !== 'cancelled'
    // O que o próprio app acabou de enviar também aparece na lista.
    return instances.length > 0 || (master !== undefined && master.updated !== link.mirror?.updated)
  }

  /** Traz para o app o que mudou no Google desde a última busca. Devolve quantos itens olhou. */
  async function pull(target: PullTarget, token: string): Promise<number> {
    const started = now() - OVERLAP_MS
    const since = new Date(Math.max(Date.parse(target.pulled_at) - OVERLAP_MS, now() - MAX_PULL_MS))
    const pages = await Promise.all(
      target.calendars.map((id) =>
        google.changes(token, id, since.toISOString()).catch((error: unknown) => {
          // A agenda sumiu ou perdeu a permissão: as outras continuam.
          if (error instanceof GoogleError && (error.status === 403 || error.status === 404)) return []
          throw error
        }),
      ),
    )
    const changed = new Map<string, { master?: RawGoogleEvent; instances: RawGoogleEvent[] }>()
    for (const event of pages.flat()) {
      const id = event.recurringEventId ?? event.id
      if (!/^pos[0-9a-f]{32}$/.test(id)) continue
      const entry = changed.get(id) ?? { instances: [] }
      if (event.recurringEventId) entry.instances.push(event)
      else entry.master = event
      changed.set(id, entry)
    }

    let count = 0
    let complete = true
    const links = changed.size ? await store.linksByEvent(target.user_id, [...changed.keys()]) : []
    for (const link of links) {
      const { master, instances } = changed.get(link.google_event_id ?? '') ?? { instances: [] }
      if (!touched(link, master, instances)) continue
      try {
        const ctx = await store.syncContext(link.user_id, link.source_type, link.source_id)
        if (!ctx) continue
        await finish(ctx, await sync(ctx, token, instances))
        count += 1
      } catch (error) {
        console.error('calendar-pull', error instanceof Error ? error.message : error)
        complete = false
      }
    }
    // Se algo falhou, a próxima busca começa do mesmo ponto.
    if (complete) await store.markPulled(target.user_id, new Date(started).toISOString())
    return count
  }

  /** A rodada do pg_cron: envia o que ficou para trás e busca o que mudou no Google. */
  async function round(): Promise<Counts & { pulled: number }> {
    const tokenFor = createTokens()
    const due = await store.dueLinks(100)
    const counts = await run(
      due.map((l) => ({ userId: l.user_id, type: l.source_type, id: l.source_id })),
      tokenFor,
    )
    let pulled = 0
    for (const target of await store.pullTargets(null, 60)) {
      try {
        const token = await tokenFor(target.user_id)
        if (token) pulled += await pull(target, token)
      } catch (error) {
        console.error('calendar-pull', error instanceof Error ? error.message : error)
      }
    }
    return { ...counts, pulled }
  }

  return { run, pull, round }
}
