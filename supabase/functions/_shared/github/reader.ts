import { type GitHubClient, isLost } from './client.ts'
import { type CommitNode, isMerge, listOf } from './query.ts'
import {
  extendHistory,
  type History,
  HISTORY_DAYS,
  placeOf,
  type Snapshot,
  snapshotOf,
  USUAL_PLACES,
} from './snapshot.ts'
import { type AppRow, type ClaimInput, type GitHubStore, type Target } from './store.ts'

export type ReaderDeps = {
  github: GitHubClient
  store: GitHubStore
  now: () => number
  sleep: (ms: number) => Promise<void>
}

/** Os avisos chegam em rajada (cada teste manda dois): esperar um pouco junta todos numa leitura só. */
const SETTLE_MS = 1500
const MAX_TURNS = 4

const secondsOf = (iso: string) => Math.floor(Date.parse(iso) / 1000)

/** Lê os repositórios reservados e guarda o retrato de cada um. */
export function createReader({ github, store, now, sleep }: ReaderDeps) {
  async function take(app: AppRow, installation: number, target: Target): Promise<Snapshot> {
    const places = target.environment ? [target.environment] : USUAL_PLACES
    let node = await github.read(app, installation, target.nodeId, places)
    const place = placeOf(node, target.environment)
    // Publica com outro nome: lê de novo, agora só as publicações dele.
    if (place && !places.includes(place)) node = await github.read(app, installation, target.nodeId, [place])
    const { launches, ...shot } = snapshotOf(node, place, now())
    const recent = listOf(node.defaultBranchRef?.target?.history)
    return { ...shot, history: await historyOf(app, installation, target, recent, launches) }
  }

  /** Os 100 últimos commits quase sempre bastam. Na primeira vez, ou depois de um intervalo, busca o resto. */
  async function historyOf(
    app: AppRow,
    installation: number,
    { nodeId, history }: Target,
    nodes: CommitNode[],
    launches: string[],
  ): Promise<History> {
    const releases = launches.map(secondsOf)
    const start = Math.floor(now() / 1000) - HISTORY_DAYS * 86_400
    const recent = nodes.filter((one) => !isMerge(one)).map((one) => secondsOf(one.committedDate))
    const oldest = Math.min(...nodes.map((one) => secondsOf(one.committedDate)))
    if (nodes.length < 100) return extendHistory(history, { from: start, commits: recent, releases }, now())
    const known = history?.commits.at(-1)
    if (known !== undefined && oldest <= known)
      return extendHistory(history, { from: oldest, commits: recent, releases }, now())
    const from = Math.max(start, known ?? start)
    const found = await github.commitTimes(app, installation, nodeId, new Date(from * 1000).toISOString())
    const commits = found.times.map(secondsOf)
    if (found.whole) return extendHistory(history, { from, commits, releases }, now())
    // Commits demais para ir até o fim: só vale daí para cá.
    return extendHistory(null, { from: Math.min(...commits), commits, releases }, now())
  }

  async function readOne(app: AppRow, installation: number, first: Target): Promise<boolean> {
    let target = first
    for (let turn = 1; ; turn += 1) {
      let next: string | null
      try {
        next = await store.save(target, await take(app, installation, target))
      } catch (error) {
        console.error('github leitura', error instanceof Error ? error.message : error)
        await store.release(target, isLost(error))
        return false
      }
      if (!next) return true
      target = { ...target, claim: next }
      if (turn === MAX_TURNS) {
        await store.release(target, false)
        return true
      }
      await sleep(SETTLE_MS)
    }
  }

  /** Quantos foram lidos. Quem perdeu a conexão não é lido: a tela mostra que falta ligar de novo. */
  async function read(input: ClaimInput): Promise<number> {
    const targets = await store.claim(input)
    const apps = new Map<string, Promise<AppRow | null>>()
    const done = await Promise.all(
      targets.map(async (target) => {
        const app = await (apps.get(target.userId) ??
          apps.set(target.userId, store.app({ userId: target.userId })).get(target.userId))
        if (app?.installation) return readOne(app, app.installation, target)
        await store.release(target, true)
        return false
      }),
    )
    return done.filter(Boolean).length
  }

  /** Confere no GitHub onde o app está instalado. Se ele foi apagado lá, as chaves daqui também vão. */
  async function connection(app: AppRow): Promise<number | null> {
    try {
      const installation = await github.installation(app)
      await store.setInstallation(app.userId, installation)
      return installation?.id ?? null
    } catch (error) {
      if (!isLost(error)) throw error
      await store.forgetApp(app.userId)
      return null
    }
  }

  return { read, connection }
}
export type Reader = ReturnType<typeof createReader>
