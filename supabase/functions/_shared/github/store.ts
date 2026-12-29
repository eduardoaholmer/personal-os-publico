import { type ServerConfig } from '../config.ts'
import { restRpc, userFromJwt } from '../store.ts'
import { type RepoChoice } from './client.ts'
import { type History, type Snapshot } from './snapshot.ts'

export type AppRow = {
  userId: string
  /** O id que vai no endereço dos avisos. */
  id: string
  appId: number
  slug: string
  installation: number | null
  key: string
  hookSecret: string
}

/** Um repositório reservado para ler. `claim` é a senha desta leitura. */
export type Target = {
  id: string
  userId: string
  nodeId: string
  environment: string | null
  history: History | null
  claim: string
}

export type ClaimInput = { userId?: string; projectId?: string; repoId?: number; minAge?: number }

export type GitHubStore = {
  userFromJwt(jwt: string): Promise<string | null>
  secrets(): Promise<{ stateSecret: string; syncSecret: string }>
  saveApp(input: {
    userId: string
    id: string
    appId: number
    slug: string
    htmlUrl: string
    key: string
    hookSecret: string
  }): Promise<void>
  forgetApp(userId: string): Promise<void>
  app(by: { userId: string } | { id: string }): Promise<AppRow | null>
  setInstallation(userId: string, installation: { id: number; account: string } | null): Promise<void>
  /** Liga o repositório ao projeto. Falso: o projeto não é desta pessoa. */
  link(userId: string, projectId: string, repo: RepoChoice): Promise<boolean>
  claim(input: ClaimInput): Promise<Target[]>
  /** Grava o retrato. Devolve a reserva da próxima leitura, se algo mudou durante esta. */
  save(target: Target, snapshot: Snapshot): Promise<string | null>
  release(target: Target, lost: boolean): Promise<void>
}

export function createGitHubStore(fetchFn: typeof fetch, config: ServerConfig): GitHubStore {
  const rpc = restRpc(fetchFn, config)
  return {
    userFromJwt: userFromJwt(fetchFn, config),

    async secrets() {
      const data = await rpc<{ state_secret: string; sync_secret: string }>('gcal_server_secrets')
      return { stateSecret: data.state_secret, syncSecret: data.sync_secret }
    },

    async saveApp({ userId, id, appId, slug, htmlUrl, key, hookSecret }) {
      await rpc('github_save_app', {
        p_user: userId,
        p_id: id,
        p_app: { app_id: appId, slug, html_url: htmlUrl },
        p_key: key,
        p_hook_secret: hookSecret,
      })
    },

    async forgetApp(userId) {
      await rpc('github_forget_app', { p_user: userId })
    },

    async app(by) {
      const row = await rpc<{
        user_id: string
        id: string
        app_id: number
        slug: string
        installation_id: number | null
        key: string
        hook_secret: string
      } | null>('github_app', 'id' in by ? { p_id: by.id } : { p_user: by.userId })
      if (!row) return null
      return {
        userId: row.user_id,
        id: row.id,
        appId: row.app_id,
        slug: row.slug,
        installation: row.installation_id,
        key: row.key,
        hookSecret: row.hook_secret,
      }
    },

    async setInstallation(userId, installation) {
      await rpc('github_set_installation', {
        p_user: userId,
        p_installation: installation?.id ?? null,
        p_account: installation?.account ?? null,
      })
    },

    async link(userId, projectId, repo) {
      try {
        await rpc('github_link', {
          p_user: userId,
          p_project: projectId,
          p_repo: {
            repo_id: repo.id,
            node_id: repo.nodeId,
            full_name: repo.name,
            is_private: repo.private,
          },
        })
        return true
      } catch (error) {
        if (error instanceof Error && error.message.includes('P0002')) return false
        throw error
      }
    },

    async claim({ userId, projectId, repoId, minAge = 0 }) {
      const rows =
        (await rpc<
          | {
              id: string
              user_id: string
              node_id: string
              environment: string | null
              history: Partial<History>
              claim: string
            }[]
          | null
        >('github_claim', {
          p_user: userId ?? null,
          p_project: projectId ?? null,
          p_repo: repoId ?? null,
          p_min_age: minAge,
        })) ?? []
      return rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        nodeId: row.node_id,
        environment: row.environment,
        history: row.history.since === undefined ? null : (row.history as History),
        claim: row.claim,
      }))
    },

    save: (target, snapshot) =>
      rpc<string | null>('github_save', { p_id: target.id, p_claim: target.claim, p_data: snapshot }),

    async release(target, lost) {
      await rpc('github_release', { p_id: target.id, p_claim: target.claim, p_lost: lost })
    },
  }
}
