import { type McpConfig } from '../config.ts'
import { bearer, fromConnector, json, routeOf } from '../http.ts'
import { createContext } from '../mcp/context.ts'
import { createDb, SessionOver } from '../mcp/db.ts'
import { answer, type Reply, VERSIONS } from '../mcp/server.ts'

export type McpDeps = { config: McpConfig; fetch: typeof fetch; now: () => number }

const MAX_BODY = 1_000_000
const CLAUDE = ['https://claude.ai', 'https://claude.com']

/** O servidor MCP: sem estado, uma resposta por pedido, com o banco vendo a conta da própria pessoa. */
export function createMcpHandler({ config, fetch: fetchFn, now }: McpDeps) {
  const resource = `${config.functionsUrl}/mcp`
  const metadataUrl = `${resource}/oauth-protected-resource`
  const authServer = `${config.functionsUrl.replace(/\/functions\/v1$/, '')}/auth/v1`
  const appUrl = config.appUrls.find((url) => url.startsWith('https://')) ?? config.appUrls[0] ?? ''

  const unauthorized = (sent: boolean) =>
    json({ error: 'sem-sessao' }, 401, {
      'WWW-Authenticate': `Bearer ${sent ? 'error="invalid_token", ' : ''}resource_metadata="${metadataUrl}"`,
    })

  /** Pergunta ao Supabase a cada pedido: desconectar vale na hora, sem esperar o token vencer. */
  async function allowed(jwt: string): Promise<boolean> {
    if (!fromConnector(jwt)) return false
    const res = await fetchFn(`${config.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: config.publicKey, Authorization: `Bearer ${jwt}` },
    })
    if (res.status >= 500) throw new Error(`auth: ${res.status}`)
    return res.ok
  }

  async function reply(req: Request, jwt: string): Promise<Response> {
    const version = req.headers.get('mcp-protocol-version')
    if (version && !VERSIONS.includes(version)) return json({ error: 'versao' }, 400)
    const text = await req.text()
    if (text.length > MAX_BODY) return json({ error: 'tamanho' }, 413)
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, 400)
    }

    let loaded: ReturnType<typeof createContext> | undefined
    const context = () => (loaded ??= createContext(createDb(fetchFn, config, jwt), new Date(now()), appUrl))
    // A versão de março de 2025 aceita vários pedidos juntos.
    if (Array.isArray(body)) {
      if (!body.length || body.length > 20) return json({ error: 'pedido' }, 400)
      const replies: Reply[] = []
      for (const one of body) {
        const answered = await answer(one, context)
        if (answered) replies.push(answered)
      }
      return replies.length ? json(replies) : new Response(null, { status: 202 })
    }
    const answered = await answer(body, context)
    return answered ? json(answered) : new Response(null, { status: 202 })
  }

  return async function handle(req: Request): Promise<Response> {
    const route = routeOf(req, 'mcp')
    if (route === 'oauth-protected-resource' && req.method === 'GET')
      return json({
        resource,
        resource_name: 'Personal OS',
        authorization_servers: [authServer],
        bearer_methods_supported: ['header'],
      })
    if (route) return json({ error: 'rota' }, 404)

    // Uma página qualquer aberta no navegador não fala com o conector.
    const origin = req.headers.get('origin')
    if (origin && !CLAUDE.includes(origin) && !config.appUrls.includes(origin))
      return json({ error: 'origem' }, 403)

    const jwt = bearer(req)
    try {
      if (!jwt || !(await allowed(jwt))) return unauthorized(Boolean(jwt))
      // Sem estado: não há conversa para acompanhar (GET) nem para encerrar (DELETE).
      if (req.method !== 'POST') return json({ error: 'metodo' }, 405, { Allow: 'POST' })
      return await reply(req, jwt)
    } catch (error) {
      if (error instanceof SessionOver) return unauthorized(true)
      console.error('mcp', error instanceof Error ? error.message : 'erro')
      return json({ error: 'indisponivel' }, 503)
    }
  }
}
