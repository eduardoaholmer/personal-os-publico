import { type ServerConfig } from '../config.ts'
import { type GitHubClient, isLost } from '../github/client.ts'
import { installUrl, manifestOf, REGISTER_URL } from '../github/manifest.ts'
import { type Reader } from '../github/reader.ts'
import { type AppRow, type GitHubStore } from '../github/store.ts'
import { bearer, corsHeaders, json, redirect, routeOf } from '../http.ts'
import { hmac, isAllowedReturn, signState, timingSafeEqual, verifyState } from '../state.ts'

export type GitHubDeps = {
  config: ServerConfig & { functionsUrl: string }
  github: GitHubClient
  store: GitHubStore
  reader: Reader
  now: () => number
  uuid: () => string
  /** Termina depois da resposta: o GitHub só espera dez segundos. */
  defer: (work: Promise<unknown>) => void
}

/** O GitHub dá uma hora para terminar o registro. */
const STATE_TTL_MS = 60 * 60_000
/** Abrir a aba lê de novo, no máximo uma vez por minuto. */
const FRESH_SECONDS = 60
/** A volta de hora em hora só pega o que nenhum aviso atualizou. */
const HOURLY_SECONDS = 50 * 60
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

type Reason = 'estado' | 'negado' | 'falha'
type Cors = Record<string, string>

const encoder = new TextEncoder()
const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export function createGitHubHandler(deps: GitHubDeps) {
  const { config, github, store, reader, now, uuid, defer } = deps
  const home = `${config.appUrls[0] ?? ''}/preferencias`

  function back(returnTo: string, reason?: Reason): Response {
    const url = new URL(returnTo)
    url.searchParams.set('github', reason ? 'erro' : 'conectado')
    if (reason) url.searchParams.set('motivo', reason)
    return redirect(url.toString())
  }

  const stateFor = async (userId: string, nonce: string, returnTo: string) =>
    signState(
      { u: userId, n: nonce, e: now() + STATE_TTL_MS, r: returnTo },
      (await store.secrets()).stateSecret,
    )
  const readState = async (state: string) =>
    verifyState(state, (await store.secrets()).stateSecret, now(), config.appUrls)

  /** O endereço para onde a pessoa vai. Sem app ainda, vai junto o que o GitHub precisa para registrar um. */
  async function start(userId: string, body: Record<string, unknown>, cors: Cors) {
    const returnTo = typeof body.returnTo === 'string' ? body.returnTo : ''
    if (!isAllowedReturn(returnTo, config.appUrls)) return json({ error: 'destino' }, 400, cors)
    const app = await store.app({ userId })
    if (app) await reader.connection(app)
    // Apagado no GitHub, ele some daqui na conferência, e começa do zero.
    if (app && (await store.app({ userId })))
      return json({ url: installUrl(app.slug, await stateFor(userId, app.id, returnTo)) }, 200, cors)
    const id = uuid()
    const state = await stateFor(userId, id, returnTo)
    const manifest = manifestOf(id, { appUrl: config.appUrls[0] ?? '', functionsUrl: config.functionsUrl })
    return json(
      { url: `${REGISTER_URL}?state=${encodeURIComponent(state)}`, manifest: JSON.stringify(manifest) },
      200,
      cors,
    )
  }

  /** O GitHub registrou o app. Guarda as chaves e segue para a escolha dos repositórios. */
  async function registered(params: URLSearchParams) {
    const check = await readState(params.get('state') ?? '')
    if (!check.ok || !UUID.test(check.payload.n)) return back(home, 'estado')
    const { u: userId, n: id, r: returnTo } = check.payload
    const code = params.get('code')
    if (!code) return back(returnTo, 'negado')
    try {
      const made = await github.register(code)
      await store.saveApp({ userId, id, ...made })
      return redirect(installUrl(made.slug, await stateFor(userId, id, returnTo)))
    } catch (error) {
      console.error('github registro', error instanceof Error ? error.message : error)
      return back(returnTo, 'falha')
    }
  }

  /**
   * A pessoa escolheu os repositórios, daqui ou direto no GitHub. O número que vem no endereço não vale
   * nada: quem diz onde o app está instalado é o próprio GitHub.
   */
  async function installed(id: string, params: URLSearchParams) {
    const check = await readState(params.get('state') ?? '')
    const returnTo = check.ok && check.payload.n === id ? check.payload.r : home
    const app = UUID.test(id) ? await store.app({ id }) : null
    if (!app) return back(returnTo, 'estado')
    try {
      if (!(await reader.connection(app))) return back(returnTo, 'negado')
      // A tela para onde a pessoa volta já mostra o que o app passou a alcançar.
      await reader.read({ userId: app.userId })
      return back(returnTo)
    } catch (error) {
      console.error('github instalação', error instanceof Error ? error.message : error)
      return back(returnTo, 'falha')
    }
  }

  /** O app da pessoa, se ele alcança algum repositório. */
  async function connected(userId: string): Promise<(AppRow & { installation: number }) | null> {
    const app = await store.app({ userId })
    return app?.installation ? { ...app, installation: app.installation } : null
  }

  async function repositories(userId: string, cors: Cors) {
    const app = await connected(userId)
    if (!app) return json({ error: 'sem-conexao' }, 409, cors)
    const list = await github.repositories(app, app.installation)
    return json(
      {
        repos: list.map(({ id, name, private: closed, pushedAt }) => ({
          id,
          name,
          private: closed,
          moved_at: pushedAt,
        })),
      },
      200,
      cors,
    )
  }

  async function link(userId: string, body: Record<string, unknown>, cors: Cors) {
    const { projectId, repoId } = body
    if (typeof projectId !== 'string' || !UUID.test(projectId) || !Number.isSafeInteger(repoId))
      return json({ error: 'pedido' }, 400, cors)
    const app = await connected(userId)
    if (!app) return json({ error: 'sem-conexao' }, 409, cors)
    // Só liga o que o app alcança: quem confirma é o GitHub.
    const repo = await github.repository(app, app.installation, repoId as number)
    if (!(await store.link(userId, projectId, repo))) return json({ error: 'projeto' }, 404, cors)
    await reader.read({ userId, projectId })
    return json({ ok: true }, 200, cors)
  }

  async function disconnect(userId: string, cors: Cors) {
    const app = await store.app({ userId })
    if (app?.installation) {
      try {
        await github.uninstall(app, app.installation)
      } catch (error) {
        // Já não estava lá: é o que a pessoa queria. Outro erro, o acesso continua e ela precisa saber.
        if (!isLost(error)) throw error
      }
    }
    if (app) await store.setInstallation(userId, null)
    return json({ ok: true }, 200, cors)
  }

  /** O GitHub avisa que algo mudou. O aviso só diz onde olhar: o que vale é o que se lê em seguida. */
  async function webhook(id: string, req: Request) {
    const app = UUID.test(id) ? await store.app({ id }) : null
    const text = await req.text()
    const given = encoder.encode(req.headers.get('x-hub-signature-256') ?? '')
    const expected = app?.hookSecret ? `sha256=${hex(await hmac(app.hookSecret, text))}` : ''
    if (!app || !expected || !timingSafeEqual(given, encoder.encode(expected)))
      return json({ error: 'assinatura' }, 401)

    const event = req.headers.get('x-github-event') ?? ''
    if (event === 'installation' || event === 'installation_repositories') {
      defer(reader.connection(app).then(() => reader.read({ userId: app.userId })))
      return json({ ok: true }, 202)
    }
    const { repository, ref } = JSON.parse(text) as {
      repository?: { id?: number; default_branch?: string }
      ref?: string
    }
    // Commit em outro ramo só interessa se tiver PR, e aí vem um aviso do PR.
    const elsewhere = event === 'push' && ref !== `refs/heads/${repository?.default_branch}`
    if (!repository?.id || elsewhere) return json({ ok: true })
    defer(reader.read({ userId: app.userId, repoId: repository.id }))
    return json({ ok: true }, 202)
  }

  async function round(req: Request) {
    const { syncSecret } = await store.secrets()
    const given = encoder.encode(req.headers.get('x-sync-secret') ?? '')
    if (!syncSecret || !timingSafeEqual(given, encoder.encode(syncSecret)))
      return json({ error: 'segredo' }, 401)
    return json({ read: await reader.read({ minAge: HOURLY_SECONDS }) })
  }

  /** Os pedidos do app, com a sessão da pessoa. */
  async function fromApp(route: string, req: Request, cors: Cors): Promise<Response> {
    const jwt = bearer(req)
    const userId = jwt ? await store.userFromJwt(jwt) : null
    if (!userId) return json({ error: 'sem-sessao' }, 401, cors)
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    try {
      if (route === 'start') return await start(userId, body, cors)
      if (route === 'repos') return await repositories(userId, cors)
      if (route === 'link') return await link(userId, body, cors)
      if (route === 'disconnect') return await disconnect(userId, cors)
      const projectId =
        typeof body.projectId === 'string' && UUID.test(body.projectId) ? body.projectId : undefined
      return json({ read: await reader.read({ userId, projectId, minAge: FRESH_SECONDS }) }, 200, cors)
    } catch (error) {
      console.error(`github ${route}`, error instanceof Error ? error.message : error)
      return isLost(error) ? json({ error: 'sem-acesso' }, 409, cors) : json({ error: 'github' }, 502, cors)
    }
  }

  return async function handle(req: Request): Promise<Response> {
    const cors = corsHeaders(req.headers.get('origin'), config.appUrls)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const [route = '', id = ''] = routeOf(req, 'github').split('/')
    const params = new URL(req.url).searchParams
    if (req.method === 'GET' && route === 'registered') return registered(params)
    if (req.method === 'GET' && route === 'installed') return installed(id, params)
    if (req.method === 'POST' && route === 'webhook') return webhook(id, req)
    if (req.method === 'POST' && route === 'round') return round(req)
    if (req.method === 'POST' && ['start', 'repos', 'link', 'refresh', 'disconnect'].includes(route))
      return fromApp(route, req, cors)
    return json({ error: 'rota' }, 404, cors)
  }
}
