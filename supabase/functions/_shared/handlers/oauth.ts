import { type Config } from '../config.ts'
import { type GoogleClient, SCOPES } from '../google.ts'
import { bearer, corsHeaders, json, redirect, routeOf } from '../http.ts'
import { pickTarget } from '../mapping.ts'
import { isAllowedReturn, signState, verifyState } from '../state.ts'
import { type Store } from '../store.ts'

export type OAuthDeps = {
  config: Config
  google: GoogleClient
  store: Store
  now: () => number
  nonce: () => string
}

const STATE_TTL_MS = 10 * 60_000

type Reason = 'negado' | 'permissao' | 'sem-token' | 'estado' | 'falha'

function back(returnTo: string, outcome: { ok: true } | { ok: false; reason: Reason }): Response {
  const url = new URL(returnTo)
  if (outcome.ok) url.searchParams.set('google', 'conectado')
  else {
    url.searchParams.set('google', 'erro')
    url.searchParams.set('motivo', outcome.reason)
  }
  return redirect(url.toString())
}

export function createOAuthHandler({ config, google, store, now, nonce }: OAuthDeps) {
  const redirectUri = `${config.functionsUrl}/google-oauth/callback`

  async function start(req: Request, cors: Record<string, string>): Promise<Response> {
    const jwt = bearer(req)
    const userId = jwt ? await store.userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)
    const body = (await req.json().catch(() => ({}))) as { returnTo?: unknown }
    const returnTo = typeof body.returnTo === 'string' ? body.returnTo : ''
    if (!isAllowedReturn(returnTo, config.appUrls)) return json({ error: 'destino' }, 400, cors)
    const { stateSecret } = await store.secrets()
    const state = await signState(
      { u: userId, n: nonce(), e: now() + STATE_TTL_MS, r: returnTo },
      stateSecret,
    )
    return json({ url: google.authUrl({ redirectUri, state }) }, 200, cors)
  }

  async function callback(req: Request): Promise<Response> {
    const params = new URL(req.url).searchParams
    const { stateSecret } = await store.secrets()
    const check = await verifyState(params.get('state') ?? '', stateSecret, now(), config.appUrls)
    if (!check.ok) return back(`${config.appUrls[0] ?? ''}/preferencias`, { ok: false, reason: 'estado' })
    const { u: userId, r: returnTo } = check.payload

    if (params.get('error')) return back(returnTo, { ok: false, reason: 'negado' })
    const code = params.get('code')
    if (!code) return back(returnTo, { ok: false, reason: 'estado' })

    try {
      const tokens = await google.exchangeCode({ code, redirectUri })
      if (!SCOPES.every((scope) => tokens.scopes.includes(scope)))
        return back(returnTo, { ok: false, reason: 'permissao' })
      if (!tokens.refreshToken) return back(returnTo, { ok: false, reason: 'sem-token' })
      const calendars = await google.calendars(tokens.accessToken)
      await store.saveAccount({
        userId,
        email: calendars.find((c) => c.primary)?.id ?? '',
        refreshToken: tokens.refreshToken,
        scopes: tokens.scopes,
        targetCalendarId: pickTarget(calendars),
      })
      return back(returnTo, { ok: true })
    } catch (error) {
      console.error('google-oauth callback', error instanceof Error ? error.message : error)
      return back(returnTo, { ok: false, reason: 'falha' })
    }
  }

  async function disconnect(req: Request, cors: Record<string, string>): Promise<Response> {
    const jwt = bearer(req)
    const userId = jwt ? await store.userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)
    const account = await store.account(userId)
    if (account) {
      try {
        await google.revoke(account.refreshToken)
      } catch (error) {
        // Quem desconecta quer sair: apaga a conta mesmo se o Google não responder.
        console.error('google-oauth revoke', error instanceof Error ? error.message : error)
      }
    }
    await store.deleteAccount(userId)
    return json({ ok: true }, 200, cors)
  }

  return async function handle(req: Request): Promise<Response> {
    const cors = corsHeaders(req.headers.get('origin'), config.appUrls)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const route = routeOf(req, 'google-oauth')
    if (req.method === 'POST' && route === 'start') return start(req, cors)
    if (req.method === 'GET' && route === 'callback') return callback(req)
    if (req.method === 'POST' && route === 'disconnect') return disconnect(req, cors)
    return json({ error: 'rota' }, 404, cors)
  }
}
