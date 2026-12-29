import { execFileSync } from 'node:child_process'

import { type Page } from '@playwright/test'

import { type GitHubClient } from '../supabase/functions/_shared/github/client.ts'
import { commit, deployment, pull, repo, run } from '../supabase/functions/_shared/github/fixtures.ts'
import { type RepoNode } from '../supabase/functions/_shared/github/query.ts'
import { createReader } from '../supabase/functions/_shared/github/reader.ts'
import { createGitHubStore } from '../supabase/functions/_shared/github/store.ts'
import { createGitHubHandler } from '../supabase/functions/_shared/handlers/github.ts'
import { env } from './claude'

/** A chave de serviço do Supabase local: a de demonstração, igual em toda máquina. */
const serviceKey = () => {
  const status = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return status.match(/^SERVICE_ROLE_KEY="?([^"\n]+)/m)?.[1] ?? ''
}

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** O repositório em dois momentos: com um PR aberto e, depois, com ele no ar e outro que não publicou. */
export const states = {
  waiting: (): RepoNode => {
    const base = { ...commit('a', '10:00', []), messageHeadline: 'Abre a vitrine', committedDate: ago(300) }
    const live = deployment(1, 'a', '10:01', [['SUCCESS', '10:05']])
    return repo([base], [when(live, 298)], { open: { nodes: [open(12, 'Obra em tela cheia')] } })
  },
  shipped: (): RepoNode => {
    const base = { ...commit('a', '10:00', []), messageHeadline: 'Abre a vitrine', committedDate: ago(300) }
    const full = { ...commit('b', '11:00', ['a']), messageHeadline: 'Obra inteira', committedDate: ago(30) }
    const broken = { ...commit('c', '12:00', ['b']), messageHeadline: 'Troca o frete', committedDate: ago(8) }
    return repo(
      [broken, full, base],
      [
        when(deployment(3, 'c', '12:01', [['FAILURE', '12:03']]), 6),
        when(deployment(2, 'b', '11:01', [['SUCCESS', '11:05']]), 28),
        when(deployment(1, 'a', '10:01', [['SUCCESS', '10:05']]), 298),
      ],
      {
        merged: {
          nodes: [{ number: 12, title: 'Obra em tela cheia', mergedAt: ago(30), mergeCommit: { oid: 'b' } }],
        },
      },
    )
  },
}

const when = (one: ReturnType<typeof deployment>, minutes: number) => ({
  ...one,
  createdAt: ago(minutes),
  statuses: { nodes: one.statuses.nodes.map((status) => ({ ...status, createdAt: ago(minutes - 1) })) },
})
const open = (number: number, title: string) => {
  const one = pull(number, [run('Tipos', 'SUCCESS'), run('Testes', 'SUCCESS')])
  return { ...one, title, createdAt: ago(60) }
}

/**
 * A função `github` roda aqui mesmo, contra o banco de verdade; só o GitHub é de mentira. As páginas dele
 * voltam sozinhas, como se a pessoa tivesse confirmado.
 */
export async function fakeGitHub(page: Page) {
  const url = env('VITE_SUPABASE_URL')
  const functionsUrl = `${url}/functions/v1`
  const config = {
    supabaseUrl: url,
    serviceKey: serviceKey(),
    appUrls: ['http://localhost:5190'],
    functionsUrl,
  }
  // Um número por teste: os avisos do GitHub chegam por ele, e as contas de teste dividem o banco.
  const installation = Math.floor(Math.random() * 2 ** 40)
  const choice = { id: installation, nodeId: `R_${installation}`, name: 'ana/loja', private: true }
  const world = { node: states.waiting(), installed: false }
  const github = {
    register: async () => ({
      appId: installation,
      slug: `personal-os-${installation}`,
      htmlUrl: 'https://github.com/settings/apps/personal-os-ana',
      key: 'chave de teste',
      hookSecret: 'segredo de teste',
    }),
    installation: async () => (world.installed ? { id: installation, account: 'ana' } : null),
    uninstall: async () => {
      world.installed = false
    },
    repositories: async () => [{ ...choice, pushedAt: ago(300) }],
    repository: async () => ({ ...choice, pushedAt: ago(300) }),
    read: async () => world.node,
    commitTimes: async () => ({ times: [], whole: true }),
  } satisfies GitHubClient
  const now = () => Date.now()
  const store = createGitHubStore(fetch, config)
  const reader = createReader({ github, store, now, sleep: async () => {} })
  const handle = createGitHubHandler({
    config,
    github,
    store,
    reader,
    now,
    uuid: () => crypto.randomUUID(),
    defer: (work) => void work.catch(() => {}),
  })

  // Um redirecionamento não passaria de novo por aqui; uma página que segue adiante, sim.
  const onward = (to: string) => ({
    contentType: 'text/html',
    body: `<script>location.replace(${JSON.stringify(to)})</script>`,
  })
  await page.route(`${functionsUrl}/github/**`, async (route) => {
    const request = route.request()
    const response = await handle(
      new Request(request.url(), {
        method: request.method(),
        headers: request.headers(),
        ...(request.method() === 'POST' ? { body: request.postData() ?? '' } : {}),
      }),
    )
    const to = response.headers.get('location')
    if (to) return route.fulfill(onward(to))
    return route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    })
  })
  await page.route('https://github.com/**', (route) => {
    const at = new URL(route.request().url())
    const state = encodeURIComponent(at.searchParams.get('state') ?? '')
    if (at.pathname === '/settings/apps/new')
      return route.fulfill(onward(`${functionsUrl}/github/registered?code=codigo&state=${state}`))
    if (at.pathname.endsWith('/installations/new')) {
      world.installed = true
      const id = hookIdOf(at.searchParams.get('state') ?? '')
      return route.fulfill(
        onward(`${functionsUrl}/github/installed/${id}?installation_id=${installation}&state=${state}`),
      )
    }
    return route.fulfill({ contentType: 'text/html', body: '<h1>GitHub</h1>' })
  })

  return {
    /** Algo mudou no GitHub, e o aviso dele chegou. */
    move: async (node: RepoNode) => {
      world.node = node
      await reader.read({ repoId: installation })
    },
  }
}

/** O endereço de volta leva o número do app registrado, que também vai dentro do `state`. */
const hookIdOf = (state: string) =>
  (JSON.parse(Buffer.from(state.split('.')[0] ?? '', 'base64url').toString()) as { n: string }).n
