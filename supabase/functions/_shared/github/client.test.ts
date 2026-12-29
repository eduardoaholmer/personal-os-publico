// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'

import { fakeFetch } from '../fake-fetch.ts'
import { createGitHubClient, GitHubError, isLost } from './client.ts'
import { repo } from './fixtures.ts'
import { appJwt } from './jwt.ts'

const NOW = 1_800_000_000_000
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
const app = { appId: 7, key: '' }
let publicKey: CryptoKey
const keys = { pkcs1: '', pkcs8: '' }

const pem = (label: string, bytes: Uint8Array) => {
  const lines = btoa(String.fromCharCode(...bytes)).match(/.{1,64}/g) ?? []
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`
}
const bytesOf = (part: string) =>
  Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0))

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2048, publicExponent: Uint8Array.from([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  )
  publicKey = pair.publicKey
  const whole = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  // O PKCS#8 é o PKCS#1 com 26 bytes na frente. O GitHub entrega sem eles.
  keys.pkcs8 = pem('PRIVATE KEY', whole)
  keys.pkcs1 = pem('RSA PRIVATE KEY', whole.slice(26))
  app.key = keys.pkcs1
})
const API = 'https://api.github.com'
const token = {
  method: 'POST',
  url: `${API}/app/installations/55/access_tokens`,
  reply: { status: 201, body: { token: 'ghs_teste', expires_at: new Date(NOW + 3_600_000).toISOString() } },
}
const setup = (handlers: Parameters<typeof fakeFetch>[0]) => {
  const { fetch, requests } = fakeFetch(handlers)
  return { client: createGitHubClient(fetch, () => NOW), requests }
}

describe('o crachá do app', () => {
  it.each(['pkcs1', 'pkcs8'] as const)('assina com a chave em %s', async (type) => {
    const [head = '', claims = '', signature = ''] = (await appJwt(7, keys[type], NOW)).split('.')
    const signed = new TextEncoder().encode(`${head}.${claims}`)
    expect(await crypto.subtle.verify(RSA, publicKey, bytesOf(signature), signed)).toBe(true)
    expect(JSON.parse(new TextDecoder().decode(bytesOf(claims)))).toEqual({
      iat: NOW / 1000 - 60,
      exp: NOW / 1000 + 540,
      iss: '7',
    })
  })
})

describe('os pedidos ao GitHub', () => {
  it('registra com o código e devolve as chaves', async () => {
    const { client, requests } = setup([
      {
        method: 'POST',
        url: `${API}/app-manifests/abc/conversions`,
        reply: {
          status: 201,
          body: {
            id: 7,
            slug: 'personal-os',
            html_url: 'https://github.com/x',
            pem: 'P',
            webhook_secret: 'S',
          },
        },
      },
    ])
    expect(await client.register('abc')).toEqual({
      appId: 7,
      slug: 'personal-os',
      htmlUrl: 'https://github.com/x',
      key: 'P',
      hookSecret: 'S',
    })
    expect(requests[0]?.headers.authorization).toBeUndefined()
  })

  it('acha a instalação ativa; suspensa é como não ter', async () => {
    const reply = (suspended_at: string | null) => [
      {
        method: 'GET',
        url: `${API}/app/installations`,
        reply: { body: [{ id: 55, suspended_at, account: { login: 'ana' } }] },
      },
    ]
    expect(await setup(reply(null)).client.installation(app)).toEqual({ id: 55, account: 'ana' })
    expect(await setup(reply('2026-12-01T00:00:00Z')).client.installation(app)).toBeNull()
  })

  it('lista os repositórios liberados, sem os arquivados, e usa o mesmo token de novo', async () => {
    const one = (id: number, pushed_at: string, archived = false) => ({
      id,
      node_id: `R_${id}`,
      full_name: `ana/r${id}`,
      private: true,
      pushed_at,
      archived,
    })
    const { client, requests } = setup([
      token,
      {
        method: 'GET',
        url: `${API}/installation/repositories`,
        reply: {
          body: { repositories: [one(1, '2026-01-01'), one(2, '2026-12-01'), one(3, '2026-12-02', true)] },
        },
      },
    ])
    expect((await client.repositories(app, 55)).map((repo) => repo.name)).toEqual(['ana/r2', 'ana/r1'])
    await client.repositories(app, 55)
    expect(requests.filter((req) => req.url.includes('access_tokens'))).toHaveLength(1)
    expect(requests.at(-1)?.headers.authorization).toBe('Bearer ghs_teste')
  })

  it('lê o repositório e nunca pede o conteúdo de um arquivo', async () => {
    const node = repo([], [])
    const { client, requests } = setup([
      token,
      { method: 'POST', url: `${API}/graphql`, reply: { body: { data: { node } } } },
    ])
    expect(await client.read(app, 55, 'R_1', ['Production'])).toEqual(node)
    const sent = JSON.parse(requests.at(-1)?.body ?? '') as { query: string; variables: unknown }
    expect(sent.variables).toEqual({ id: 'R_1', places: ['Production'] })
    expect(sent.query).not.toMatch(/\b(text|patch|blob|tree|entries|body\w*|object)\b/)
  })

  it('segue as páginas das datas', async () => {
    const page = (date: string, endCursor: string | null) => ({
      body: {
        data: {
          node: {
            defaultBranchRef: {
              target: {
                history: {
                  nodes: [
                    { committedDate: date, parents: { totalCount: 1 } },
                    { committedDate: '2026-12-01T00:00:00Z', parents: { totalCount: 2 } },
                  ],
                  pageInfo: { hasNextPage: endCursor !== null, endCursor },
                },
              },
            },
          },
        },
      },
    })
    const { client } = setup([
      token,
      {
        method: 'POST',
        url: `${API}/graphql`,
        reply: ({ body }) => (body.includes('"cursor":"p2"') ? page('b', null) : page('a', 'p2')),
      },
    ])
    expect(await client.commitTimes(app, 55, 'R_1', '2026-11-01T00:00:00Z')).toEqual({
      times: ['a', 'b'],
      whole: true,
    })
  })
})

describe('quando o acesso acabou', () => {
  const failing = async (reply: { status?: number; body?: unknown }) => {
    const { client } = setup([token, { method: 'POST', url: `${API}/graphql`, reply }])
    return client.read(app, 55, 'R_1', []).catch((error: unknown) => error)
  }
  it('repositório que sumiu é acesso perdido', async () => {
    expect(isLost(await failing({ body: { data: { node: null }, errors: [{ type: 'NOT_FOUND' }] } }))).toBe(
      true,
    )
    expect(isLost(await failing({ body: { data: { node: null } } }))).toBe(true)
    expect(isLost(await failing({ status: 401 }))).toBe(true)
  })
  it('limite de pedidos ou GitHub fora do ar, não', async () => {
    expect(isLost(await failing({ body: { errors: [{ type: 'RATE_LIMITED' }] } }))).toBe(false)
    expect(isLost(await failing({ body: { data: null, errors: [{ type: 'INTERNAL' }] } }))).toBe(false)
    expect(isLost(await failing({ status: 502 }))).toBe(false)
    expect(isLost(new Error('rede'))).toBe(false)
  })
  it('403 com o limite estourado também não', async () => {
    const limited = (async () =>
      new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } })) as typeof fetch
    const error = await createGitHubClient(limited, () => NOW)
      .installation(app)
      .catch((one: unknown) => one)
    expect(error).toBeInstanceOf(GitHubError)
    expect(isLost(error)).toBe(false)
  })
})
