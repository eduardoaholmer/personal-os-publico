import { appJwt } from './jwt.ts'
import { type List, type RepoNode, listOf, REPO_QUERY, TIMES_QUERY } from './query.ts'

const API = 'https://api.github.com'

export class GitHubError extends Error {
  readonly status: number
  constructor(status: number, what: string) {
    super(`GitHub ${what}: ${status}`)
    this.status = status
  }
}

/** O acesso acabou de verdade: o app foi tirado, o repositório sumiu ou não foi liberado. */
export const isLost = (error: unknown) =>
  error instanceof GitHubError && [401, 403, 404, 410].includes(error.status)

export type AppKey = { appId: number; key: string }
export type Installation = { id: number; account: string }
export type RepoChoice = {
  id: number
  nodeId: string
  name: string
  private: boolean
  pushedAt: string | null
}

type RawRepo = {
  id: number
  node_id: string
  full_name: string
  private: boolean
  archived?: boolean
  pushed_at: string | null
}
const viewRepo = (raw: RawRepo): RepoChoice => ({
  id: raw.id,
  nodeId: raw.node_id,
  name: raw.full_name,
  private: raw.private,
  pushedAt: raw.pushed_at,
})

/** Só o que é dito aqui sai para o GitHub. Nenhum endereço que devolve o conteúdo de um arquivo. */
export function createGitHubClient(fetchFn: typeof fetch, now: () => number) {
  /** O token de uma instalação vale uma hora; serve de novo enquanto faltar mais de cinco minutos. */
  const tokens = new Map<number, { token: string; until: number }>()

  async function call<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
    const what = `${method} ${path.replace(/\d{3,}|(?<=app-manifests\/)[^/]+/g, '…')}`
    const res = await fetchFn(`${API}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'personal-os',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (!res.ok) {
      // Passou do limite de pedidos também responde 403, e não quer dizer que o acesso acabou.
      const limited = res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')
      throw new GitHubError(res.status === 403 && limited ? 429 : res.status, what)
    }
    return (res.status === 204 ? null : await res.json()) as T
  }

  async function tokenOf(app: AppKey, installation: number): Promise<string> {
    const known = tokens.get(installation)
    if (known && known.until > now() + 5 * 60_000) return known.token
    const made = await call<{ token: string; expires_at: string }>(
      'POST',
      `/app/installations/${installation}/access_tokens`,
      await appJwt(app.appId, app.key, now()),
    )
    tokens.set(installation, { token: made.token, until: Date.parse(made.expires_at) })
    return made.token
  }

  /** O repositório pelo id do GitHub, que não muda quando ele troca de nome. */
  async function ask<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
    const { data, errors } = await call<{
      data?: { node: T | null } | null
      errors?: { type?: string }[]
    }>('POST', '/graphql', token, { query, variables })
    if (data?.node) return data.node
    const types = (errors ?? []).map((one) => one.type ?? '')
    if (types.includes('RATE_LIMITED')) throw new GitHubError(429, 'repositório')
    // Sem erro nenhum, ou com "não achei": ele não está mais ao alcance do app.
    const gone = types.every((type) => type === 'NOT_FOUND' || type === 'FORBIDDEN')
    throw new GitHubError(gone ? 404 : 502, 'repositório')
  }

  return {
    /** Troca o código do registro pelas chaves do app novo. Vale uma vez só. */
    async register(code: string) {
      const made = await call<{
        id: number
        slug: string
        html_url: string
        pem: string
        webhook_secret: string | null
      }>('POST', `/app-manifests/${encodeURIComponent(code)}/conversions`)
      return {
        appId: made.id,
        slug: made.slug,
        htmlUrl: made.html_url,
        key: made.pem,
        hookSecret: made.webhook_secret ?? '',
      }
    },

    /** Onde o app está instalado. Ele é privado: só pode ser na conta de quem o registrou. */
    async installation(app: AppKey): Promise<Installation | null> {
      const list = await call<
        { id: number; suspended_at: string | null; account: { login?: string } | null }[]
      >('GET', '/app/installations?per_page=100', await appJwt(app.appId, app.key, now()))
      const active = list.find((one) => !one.suspended_at)
      return active ? { id: active.id, account: active.account?.login ?? '' } : null
    },

    async uninstall(app: AppKey, installation: number) {
      tokens.delete(installation)
      await call('DELETE', `/app/installations/${installation}`, await appJwt(app.appId, app.key, now()))
    },

    /** Os repositórios que a pessoa liberou, o mexido há menos tempo primeiro. */
    async repositories(app: AppKey, installation: number): Promise<RepoChoice[]> {
      const token = await tokenOf(app, installation)
      const all: RawRepo[] = []
      for (let page = 1; page <= 5; page += 1) {
        const { repositories } = await call<{ repositories: RawRepo[] }>(
          'GET',
          `/installation/repositories?per_page=100&page=${page}`,
          token,
        )
        all.push(...repositories)
        if (repositories.length < 100) break
      }
      return all
        .filter((one) => !one.archived)
        .map(viewRepo)
        .sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? ''))
    },

    async repository(app: AppKey, installation: number, id: number): Promise<RepoChoice> {
      return viewRepo(await call<RawRepo>('GET', `/repositories/${id}`, await tokenOf(app, installation)))
    },

    async read(app: AppKey, installation: number, nodeId: string, places: string[]): Promise<RepoNode> {
      return ask<RepoNode>(await tokenOf(app, installation), REPO_QUERY, { id: nodeId, places })
    },

    /** As datas dos commits desde um momento. `whole`: se deu para ir até o fim. */
    async commitTimes(app: AppKey, installation: number, nodeId: string, since: string) {
      const token = await tokenOf(app, installation)
      const times: string[] = []
      let cursor: string | null = null
      for (let page = 0; page < 12; page += 1) {
        type Page = {
          defaultBranchRef: {
            target: {
              history:
                | (NonNullable<List<{ committedDate: string; parents: { totalCount: number } }>> & {
                    pageInfo: { hasNextPage: boolean; endCursor: string | null }
                  })
                | null
            } | null
          } | null
        }
        const node: Page = await ask<Page>(token, TIMES_QUERY, { id: nodeId, since, cursor })
        const history = node.defaultBranchRef?.target?.history
        const own = listOf(history).filter((one) => one.parents.totalCount < 2)
        times.push(...own.map((one) => one.committedDate))
        if (!history?.pageInfo.hasNextPage) return { times, whole: true }
        cursor = history.pageInfo.endCursor
      }
      return { times, whole: false }
    },
  }
}
export type GitHubClient = ReturnType<typeof createGitHubClient>
