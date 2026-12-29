import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { expect, type Page } from '@playwright/test'

import { createMcpHandler } from '../supabase/functions/_shared/handlers/mcp.ts'

export const env = (name: string) =>
  process.env[name] ??
  readFileSync('.env.local', 'utf8')
    .match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]
    ?.trim() ??
  ''
const AUTH = () => `${env('VITE_SUPABASE_URL')}/auth/v1`
export const CLAUDE = 'https://claude.ai/api/mcp/auth_callback'

/** O que o Claude faz ao conectar: registra-se e abre o endereço de autorização. */
export async function askAccess(returnTo: string, name = 'Claude') {
  const post = (path: string, body: string, type: string) =>
    fetch(`${AUTH()}${path}`, { method: 'POST', headers: { 'Content-Type': type }, body })
  const client = (await (
    await post(
      '/oauth/clients/register',
      JSON.stringify({
        client_name: name,
        redirect_uris: [returnTo],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
      'application/json',
    )
  ).json()) as { client_id: string }
  const verifier = randomBytes(32).toString('base64url')
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: client.client_id,
    redirect_uri: returnTo,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'prova',
    scope: 'openid',
  })
  const token = (params: Record<string, string>) =>
    post(
      '/oauth/token',
      new URLSearchParams({ client_id: client.client_id, ...params }).toString(),
      'application/x-www-form-urlencoded',
    )
  return {
    url: `${AUTH()}/oauth/authorize?${query}`,
    exchange: async (code: string) =>
      (await (
        await token({
          grant_type: 'authorization_code',
          code,
          redirect_uri: returnTo,
          code_verifier: verifier,
        })
      ).json()) as { access_token: string; refresh_token: string },
    refresh: (refresh_token: string) => token({ grant_type: 'refresh_token', refresh_token }),
  }
}

/** O Claude não é aberto de verdade: a volta para nele e o teste lê o endereço. */
export async function catchReturn(page: Page) {
  await page.route('https://claude.ai/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Claude</h1>' }),
  )
  return async () => {
    await page.waitForURL((url) => url.host === 'claude.ai')
    return new URL(page.url()).searchParams
  }
}

/** Conecta pela tela, como a pessoa, e devolve os tokens que o Claude recebe. */
export async function connectClaude(page: Page) {
  const returned = await catchReturn(page)
  const claude = await askAccess(CLAUDE)
  await page.goto(claude.url)
  await page.getByRole('button', { name: 'Conectar' }).click()
  return claude.exchange((await returned()).get('code') ?? '')
}

export type Answer = Record<string, unknown>

/**
 * As ferramentas, como o Claude as usa. A função roda aqui mesmo, sem o servidor de funções: é o mesmo
 * código, com o token que ele recebe.
 */
export function claudeTools(accessToken: string) {
  const url = env('VITE_SUPABASE_URL')
  const handle = createMcpHandler({
    config: {
      supabaseUrl: url,
      publicKey: env('VITE_SUPABASE_ANON_KEY'),
      functionsUrl: `${url}/functions/v1`,
      appUrls: ['https://os.exemplo.test'],
    },
    fetch,
    now: () => Date.now(),
  })
  const raw = async (name: string, args: Answer = {}) => {
    const response = await handle(
      new Request(`${url}/functions/v1/mcp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: args },
        }),
      }),
    )
    const { result } = (await response.json()) as {
      result: { isError?: boolean; content: [{ text: string }] }
    }
    return { failed: result.isError === true, text: result.content[0].text }
  }
  return {
    use: async <T = Answer>(name: string, args: Answer = {}): Promise<T> => {
      const { failed, text } = await raw(name, args)
      expect(failed, `${name}: ${text}`).toBe(false)
      return JSON.parse(text) as T
    },
    refused: async (name: string, args: Answer = {}) => {
      const { failed, text } = await raw(name, args)
      expect(failed, `${name} devia recusar: ${text}`).toBe(true)
      return text
    },
  }
}
