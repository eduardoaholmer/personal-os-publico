/** CORS só para os endereços do app; qualquer outra origem recebe o primeiro deles. */
export function corsHeaders(origin: string | null, appUrls: string[]): Record<string, string> {
  const allowed = origin && appUrls.includes(origin) ? origin : (appUrls[0] ?? '')
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  })
}

export function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })
}

/** O que vem depois do nome da função: ".../google-oauth/start" → "start". */
export function routeOf(req: Request, fn: string): string {
  const path = new URL(req.url).pathname
  const at = path.indexOf(`/${fn}`)
  if (at === -1) return ''
  return path.slice(at + fn.length + 1).replace(/^\/+|\/+$/g, '')
}

export function bearer(req: Request): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')
  return match?.[1] ?? null
}

/**
 * O token veio de um programa conectado (o Claude), e não do app? Só lê o que o token diz: quem confirma
 * se ele vale é o Supabase.
 */
export function fromConnector(jwt: string): boolean {
  try {
    const part = (jwt.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
    return typeof (JSON.parse(atob(part)) as { client_id?: unknown }).client_id === 'string'
  } catch {
    return false
  }
}
