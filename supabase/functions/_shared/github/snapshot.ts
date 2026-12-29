import {
  type CheckNode,
  type CommitNode,
  type DeploymentNode,
  isMerge,
  listOf,
  type PullNode,
  type RepoNode,
  type StatusNode,
} from './query.ts'

/**
 * O retrato de um repositório: o que a tela desenha, já com cada commit na publicação que o levou.
 * No app, quem lê é features/projects/code.ts.
 */
export type Commit = { sha: string; title: string; at: string; add: number; del: number }

export type Release = {
  id: number
  sha: string
  /** no ar, já esteve no ar, publicando agora, não publicou. */
  state: 'live' | 'past' | 'running' | 'failed'
  /** Quando foi ao ar ou falhou; publicando, quando começou. */
  at: string
  /** Em qual tentativa. */
  tries: number
  log: string | null
  commits: Commit[]
}

export type Check = { name: string; state: 'ok' | 'fail' | 'run' }

export type Pull = {
  number: number
  title: string
  draft: boolean
  /** Mexe nas mesmas linhas que já mudaram no ramo principal: não entra sem alguém resolver. */
  conflict: boolean
  at: string
  commits: number
  files: number
  checks: Check[]
  /** Desde quando está como está: o último commit ou o último teste que terminou. */
  since: string
}

export type Merged = {
  number: number
  title: string
  at: string
  /** Quando foi ao ar. Nulo: ainda não foi. Num repositório que não publica, é quando entrou. */
  live_at: string | null
}

/** Segundos desde 1970. `since`: antes disso o app não sabe, e não mostra conta nenhuma. */
export type History = { since: number; commits: number[]; releases: number[] }

export type Snapshot = {
  full_name: string
  is_private: boolean
  branch: string | null
  site_url: string | null
  environment: string | null
  releases: Release[]
  ahead: Commit[]
  pulls: Pull[]
  merged: Merged[]
  history: History
  moved_at: string | null
}

const TITLE_SIZE = 200
const RELEASES_KEPT = 12
const COMMITS_KEPT = 60
/** Publicação sem resultado há tanto tempo não está mais acontecendo. */
const STUCK_MS = 3 * 60 * 60_000
export const HISTORY_DAYS = 60

/** Nomes comuns de quem publica em produção, para a primeira leitura. */
export const USUAL_PLACES = ['Production', 'production', 'Prod', 'prod', 'live', 'github-pages']
const isLivePlace = (name: string) => /^(prod(uction)?|live|github-pages)\b/i.test(name)

/** Onde o repositório publica para valer. Continua no mesmo enquanto ele existir. */
export function placeOf(node: RepoNode, saved: string | null): string | null {
  const names = [...listOf(node.recent), ...listOf(node.deployments)]
    .map((one) => one.environment ?? '')
    .filter(isLivePlace)
  if (!names.length || (saved && names.includes(saved))) return saved
  const count = (name: string) => names.filter((one) => one === name).length
  return [...new Set(names)].sort((a, b) => count(b) - count(a) || a.localeCompare(b))[0] ?? null
}

const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const cut = (text: string) => (text.length > TITLE_SIZE ? `${text.slice(0, TITLE_SIZE - 1)}…` : text)
const webUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null)
const latest = (dates: (string | null | undefined)[]) =>
  dates
    .filter((one): one is string => Boolean(one))
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1) ?? null

const viewCommit = (node: CommitNode): Commit => ({
  sha: node.oid,
  title: cut(node.messageHeadline),
  at: node.committedDate,
  add: node.additions,
  del: node.deletions,
})

/** Um commit e tudo o que veio antes dele, dentro do que foi lido. */
function reachFrom(commits: Map<string, CommitNode>) {
  return (sha: string | undefined): Set<string> => {
    const seen = new Set<string>()
    const queue = sha ? [sha] : []
    for (let next = queue.pop(); next; next = queue.pop()) {
      const node = commits.get(next)
      if (!node || seen.has(next)) continue
      seen.add(next)
      queue.push(...listOf(node.parents).map((parent) => parent.oid))
    }
    return seen
  }
}

type Attempt = {
  id: number
  sha: string
  state: 'ok' | 'running' | 'failed'
  created: string
  at: string
  log: string | null
  site: string | null
}

/** O que aconteceu com uma publicação. Nulo: cancelada, ou parada sem resposta. */
function attemptOf(node: DeploymentNode, now: number): Attempt | null {
  const statuses = listOf(node.statuses).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const last = statuses.at(-1)
  const view = (state: Attempt['state'], from: StatusNode | undefined, at: string): Attempt => ({
    id: node.databaseId ?? seconds(node.createdAt),
    sha: node.commitOid,
    state,
    created: node.createdAt,
    at,
    log: webUrl(from?.logUrl),
    site: webUrl(from?.environmentUrl),
  })
  // Quando outra toma o lugar dela, o último estado vira "inativa": o que vale é ter ido ao ar.
  const success = statuses.find((one) => one.state === 'SUCCESS')
  if (success) return view('ok', success, success.createdAt)
  if (last?.state === 'FAILURE' || last?.state === 'ERROR') return view('failed', last, last.createdAt)
  if (last?.state === 'INACTIVE' || now - Date.parse(node.createdAt) > STUCK_MS) return null
  return view('running', last, node.createdAt)
}

/** Cada commit fica na primeira publicação que o levou; as que falharam no caminho viram tentativas. */
function releasesOf(node: RepoNode, place: string | null, now: number) {
  const history = listOf(node.defaultBranchRef?.target?.history)
  const commits = new Map(history.map((one) => [one.oid, one]))
  const reach = reachFrom(commits)
  const pick = (shas: Set<string>, except: Set<string>) =>
    history.filter((one) => shas.has(one.oid) && !except.has(one.oid))
  const show = (nodes: CommitNode[], most = COMMITS_KEPT) =>
    nodes
      .filter((one) => !isMerge(one))
      .slice(0, most)
      .map(viewCommit)

  const attempts = listOf(node.deployments)
    .filter((one) => one.environment === place)
    .map((one) => attemptOf(one, now))
    .filter((one) => one !== null)
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created))

  const releases: (Omit<Release, 'commits'> & { brought: CommitNode[] })[] = []
  /** Em qual publicação cada commit foi ao ar. */
  const liveAt = new Map<string, string>()
  let covered = new Set<string>()
  let failures = 0
  let live: Attempt | undefined
  for (const attempt of attempts) {
    if (attempt.state === 'failed') failures += 1
    if (attempt.state !== 'ok') continue
    const shas = reach(attempt.sha)
    const brought = pick(shas, covered)
    for (const { oid } of brought) liveAt.set(oid, attempt.at)
    // Publicar de novo o mesmo código não traz nada de novo: a data continua a da primeira vez.
    if (brought.length) {
      const { id, sha, at, log } = attempt
      releases.push({ id, sha, state: 'past', at, tries: failures + 1, log, brought })
    }
    covered = new Set([...covered, ...shas])
    failures = 0
    live = attempt
  }

  // Com o histórico cortado, a mais antiga juntaria tudo o que veio antes dela.
  if (history.length >= 100 && releases.length > 1)
    for (const { oid } of releases.shift()?.brought ?? []) liveAt.delete(oid)

  const onAir = reach(live?.sha)
  const current = releases.findLast((one) => onAir.has(one.sha))
  if (current) current.state = 'live'
  // Está no ar, mas o que ela levou já ficou para trás do que foi lido.
  else if (live) {
    const { id, sha, at, log } = live
    releases.push({ id, sha, state: 'live', at, tries: 1, log, brought: [] })
  }

  // Só a última tentativa depois da que está no ar interessa: as outras ela já substituiu.
  const last = attempts.at(-1)
  let trying = new Set<string>()
  if (last && last.state !== 'ok') {
    trying = reach(last.sha)
    const { id, sha, at, log } = last
    releases.push({
      id,
      sha,
      state: last.state,
      at,
      tries: last.state === 'failed' ? failures : failures + 1,
      log,
      brought: pick(trying, onAir),
    })
  }

  const head = reach(node.defaultBranchRef?.target?.oid)
  return {
    releases: releases
      .slice(-RELEASES_KEPT)
      .map(({ brought, ...one }): Release => ({ ...one, commits: show(brought) })),
    ahead: show(pick(head, new Set([...onAir, ...trying])), place ? COMMITS_KEPT : 100),
    liveAt,
    site: live?.site ?? null,
    launches: attempts.filter((one) => one.state === 'ok').map((one) => one.at),
  }
}

const FAILED = new Set(['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE', 'ACTION_REQUIRED', 'CANCELLED'])

function checkOf(node: CheckNode): (Check & { at: string }) | null {
  if (node.__typename === 'StatusContext') {
    const state = node.state === 'SUCCESS' ? 'ok' : /^(FAILURE|ERROR)$/.test(node.state) ? 'fail' : 'run'
    return { name: node.context, state, at: node.createdAt }
  }
  const at = node.completedAt ?? node.startedAt ?? ''
  if (node.status !== 'COMPLETED') return { name: node.name, state: 'run', at }
  // Pulado ou velho não passou nem falhou.
  if (node.conclusion === 'SKIPPED' || node.conclusion === 'STALE') return null
  return { name: node.name, state: FAILED.has(node.conclusion ?? '') ? 'fail' : 'ok', at }
}

/** Um resultado por teste: rodou de novo, vale o último. */
function checksOf(nodes: CheckNode[]) {
  const byName = new Map<string, Check & { at: string }>()
  for (const check of nodes.map(checkOf)) {
    if (!check) continue
    const known = byName.get(check.name)
    if (!known || check.state === 'run' || (known.state !== 'run' && check.at >= known.at))
      byName.set(check.name, check)
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function pullOf(node: PullNode): Pull {
  const head = (node.commits.nodes ?? []).at(-1)?.commit
  const checks = checksOf(listOf(head?.statusCheckRollup?.contexts))
  return {
    number: node.number,
    title: cut(node.title),
    draft: node.isDraft,
    conflict: node.mergeable === 'CONFLICTING',
    at: node.createdAt,
    commits: node.commits.totalCount,
    files: node.changedFiles,
    checks: checks.map(({ name, state }) => ({ name, state })),
    since: latest([node.createdAt, head?.committedDate, ...checks.map((one) => one.at)]) ?? node.createdAt,
  }
}

/** O que já se sabia antes do que veio agora, e o que veio agora. */
const extend = (old: number[], fresh: number[], from: number) => [
  ...old.filter((at) => at < from),
  ...[...fresh].sort((a, b) => a - b),
]

/**
 * Junta as datas novas às guardadas. `times` são as dos commits desde `from`; as mais velhas que dois meses
 * saem da conta.
 */
export function extendHistory(
  old: History | null,
  times: { from: number; commits: number[]; releases: number[] },
  now: number,
): History {
  const oldest = Math.floor(now / 1000) - HISTORY_DAYS * 86_400
  const since = Math.max(oldest, Math.min(old?.since ?? times.from, times.from))
  const keep = (list: number[]) => list.filter((at) => at >= since)
  const [first = times.from] = [...times.releases].sort((a, b) => a - b)
  return {
    since,
    commits: keep(extend(old?.commits ?? [], times.commits, times.from)),
    releases: keep(extend(old?.releases ?? [], times.releases, first)),
  }
}

export function snapshotOf(
  node: RepoNode,
  place: string | null,
  now: number,
): Omit<Snapshot, 'history'> & {
  launches: string[]
} {
  const { releases, ahead, liveAt, site, launches } = releasesOf(node, place, now)
  const pulls = listOf(node.open).map(pullOf)
  const [head] = listOf(node.defaultBranchRef?.target?.history)
  return {
    full_name: node.nameWithOwner,
    is_private: node.isPrivate,
    branch: node.defaultBranchRef?.name ?? null,
    site_url: place ? (webUrl(node.homepageUrl) ?? site) : null,
    environment: place,
    releases,
    ahead,
    pulls,
    merged: listOf(node.merged).flatMap((one) =>
      one.mergedAt
        ? [
            {
              number: one.number,
              title: cut(one.title),
              at: one.mergedAt,
              live_at: place ? (liveAt.get(one.mergeCommit?.oid ?? '') ?? null) : one.mergedAt,
            },
          ]
        : [],
    ),
    moved_at: latest([
      head?.committedDate,
      launches.at(-1),
      ...listOf(node.open).map((one) => (one.commits.nodes ?? []).at(-1)?.commit.committedDate),
    ]),
    launches,
  }
}
