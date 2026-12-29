import { type Config } from '../config.ts'
import { type GoogleClient, GoogleError, type RawGoogleEvent } from '../google.ts'
import { bearer, corsHeaders, json } from '../http.ts'
import { calendarName, isMirrored, type SlimEvent, slimEvent, wallClock, writable } from '../mapping.ts'
import { createMirror } from '../mirror.ts'
import { type Store } from '../store.ts'

export type CalendarDeps = { config: Config; google: GoogleClient; store: Store; now: () => number }

const MAX_RANGE_MS = 62 * 86_400_000

type Body = { action?: unknown; from?: unknown; to?: unknown }

function validRange(body: Body): { from: string; to: string } | null {
  if (typeof body.from !== 'string' || typeof body.to !== 'string') return null
  const from = Date.parse(body.from)
  const to = Date.parse(body.to)
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from || to - from > MAX_RANGE_MS) return null
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
}

const revokedToken = (error: unknown) =>
  error instanceof GoogleError && (error.reason === 'invalid_grant' || error.status === 401)

export function createCalendarHandler({ config, google, store, now }: CalendarDeps) {
  const mirror = createMirror({ config, google, store, now })

  /** Quem abre a agenda já vê o que mudou no Google. Se falhar, a rodada do pg_cron busca depois. */
  async function pull(userId: string, token: string): Promise<number> {
    try {
      const [target] = await store.pullTargets(userId, 60)
      return target ? await mirror.pull(target, token) : 0
    } catch (error) {
      if (revokedToken(error)) throw error
      console.error('google-calendar', error instanceof Error ? error.message : error)
      return 0
    }
  }

  return async function handle(req: Request): Promise<Response> {
    const cors = corsHeaders(req.headers.get('origin'), config.appUrls)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'rota' }, 404, cors)

    const jwt = bearer(req)
    const userId = jwt ? await store.userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)

    const body = (await req.json().catch(() => ({}))) as Body
    const range = body.action === 'events' ? validRange(body) : null
    if (body.action === 'events' && !range) return json({ error: 'intervalo' }, 400, cors)
    if (body.action !== 'events' && body.action !== 'calendars') return json({ error: 'acao' }, 400, cors)

    const account = await store.account(userId)
    if (!account) return json({ error: 'desconectado' }, 200, cors)
    if (account.status === 'revoked') return json({ error: 'reconnect' }, 200, cors)

    try {
      const token = await google.accessToken(account.refreshToken)
      const calendars = await google.calendars(token)

      if (!range) {
        return json(
          {
            calendars: calendars.map((c) => ({
              id: c.id,
              name: calendarName(c),
              color: c.backgroundColor ?? '',
              primary: Boolean(c.primary),
              writable: writable(c),
            })),
          },
          200,
          cors,
        )
      }

      // freeBusyReader só vê ocupado/livre: não dá para listar eventos.
      const readable = calendars.filter((c) => c.accessRole !== 'freeBusyReader')
      const [pulled, results] = await Promise.all([
        pull(userId, token),
        Promise.allSettled(readable.map((c) => google.events(token, c.id, range))),
      ])
      const detached = await store.detachedDays(userId)
      const isDetached = (raw: RawGoogleEvent) => {
        const at = raw.originalStartTime
        const day = at?.date ?? (at?.dateTime && wallClock(Date.parse(at.dateTime), account.timeZone).day)
        return Boolean(day && detached[raw.recurringEventId ?? '']?.includes(day))
      }
      const events: SlimEvent[] = []
      let partial = false
      for (const [i, result] of results.entries()) {
        const calendar = readable[i]
        if (!calendar) continue
        if (result.status === 'rejected') {
          if (revokedToken(result.reason)) throw result.reason
          partial = true
          continue
        }
        for (const raw of result.value) {
          if (isMirrored(raw) && !isDetached(raw)) continue
          const slim = slimEvent(raw, calendar)
          if (slim) events.push(slim)
        }
      }
      return json({ events, partial, pulled }, 200, cors)
    } catch (error) {
      if (revokedToken(error)) {
        await store.markRevoked(userId)
        return json({ error: 'reconnect' }, 200, cors)
      }
      console.error('google-calendar', error instanceof Error ? error.message : error)
      return json({ error: 'google' }, 502, cors)
    }
  }
}
