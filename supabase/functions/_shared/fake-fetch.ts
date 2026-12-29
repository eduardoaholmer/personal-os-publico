/** fetch de mentira para os testes: cada handler responde a um método + começo de URL. */
export type FakeRequest = { method: string; url: string; headers: Record<string, string>; body: string }
type Reply = { status?: number; body?: unknown }
type Handler = { method: string; url: string; reply: Reply | ((req: FakeRequest) => Reply) }

export function fakeFetch(handlers: Handler[]) {
  const requests: FakeRequest[] = []
  const fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input)
    const method = (init.method ?? 'GET').toUpperCase()
    const headers = Object.fromEntries(new Headers(init.headers).entries())
    const body = typeof init.body === 'string' ? init.body : init.body ? String(init.body) : ''
    const req = { method, url, headers, body }
    requests.push(req)
    const handler = handlers.find((h) => h.method === method && url.startsWith(h.url))
    if (!handler)
      return new Response(JSON.stringify({ error: `sem handler para ${method} ${url}` }), { status: 599 })
    const reply = typeof handler.reply === 'function' ? handler.reply(req) : handler.reply
    const status = reply.status ?? 200
    const text = reply.body === undefined ? null : JSON.stringify(reply.body)
    return new Response(status === 204 ? null : text, { status })
  }
  return { fetch: fetch as typeof globalThis.fetch, requests }
}
