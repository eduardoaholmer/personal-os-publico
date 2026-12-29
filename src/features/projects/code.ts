import { type Task } from '@/features/tasks'
import { type Tables } from '@/lib/database.types'
import { daysBetween, localDateKey, localTime } from '@/lib/dates'

import {
  type Check,
  type Commit,
  type Merged,
  type Pull,
  type Release,
  type Snapshot,
} from '../../../supabase/functions/_shared/github/snapshot.ts'
import { type Clock } from './overview'
import { count, dateText } from './words'

export type { Check, Commit, Merged, Pull }
export type PullNote = { text: string; state?: string; late: boolean }

type Row = Tables<'project_repos'>
type Shot = Pick<Snapshot, 'releases' | 'ahead' | 'pulls' | 'merged' | 'history'>

/** O repositório de um projeto, como o GitHub estava na última leitura. */
export type Repo = Omit<Row, keyof Shot> & Shot

const NEVER = Number.MAX_SAFE_INTEGER
/** Só o servidor escreve nesta tabela, e no formato de `Snapshot`. Antes da primeira leitura, vem vazia. */
export const asRepo = (row: Row): Repo => {
  const shot = row as unknown as Shot
  return { ...row, ...shot, history: { ...{ since: NEVER, commits: [], releases: [] }, ...shot.history } }
}

// Datas -------------------------------------------------------------------------------------------

const dayOf = (iso: string, { timeZone }: Clock) => localDateKey(new Date(iso), timeZone)

/** "hoje", "ontem" ou "3 dez". */
export function dayWord(day: string, today: string): string {
  const days = daysBetween(day, today)
  return days === 0 ? 'hoje' : days === 1 ? 'ontem' : dateText(day, today)
}

const timeOf = (iso: string, clock: Clock) => localTime(new Date(iso), clock.timeZone)

/** "ontem, 18:20". */
const momentWords = (iso: string, clock: Clock) =>
  `${dayWord(dayOf(iso, clock), clock.today)}, ${timeOf(iso, clock)}`

/** "às 11:35" ou "ontem, 18:20". */
const atWords = (iso: string, clock: Clock) =>
  dayOf(iso, clock) === clock.today ? `às ${timeOf(iso, clock)}` : momentWords(iso, clock)

/** "agora", "há 2 min", "há 3 h"; de um dia em diante, o dia. */
function agoWords(iso: string, clock: Clock): string {
  const minutes = Math.floor((clock.now.getTime() - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  return minutes < 24 * 60 ? `há ${Math.floor(minutes / 60)} h` : momentWords(iso, clock)
}

/** Quando o app olhou o GitHub pela última vez. Sem internet, o que se vê é daquela hora. */
export function readWords(readAt: string, clock: Clock, online: boolean): string {
  if (!online) return `Como estava ${atWords(readAt, clock)}`
  const minutes = Math.floor((clock.now.getTime() - Date.parse(readAt)) / 60_000)
  if (minutes < 1) return 'Lido agora'
  return minutes < 60 ? `Lido há ${count(minutes, 'minuto', 'minutos')}` : `Lido ${agoWords(readAt, clock)}`
}

// Por dia ------------------------------------------------------------------------------------------

/** O que andou no código em um dia. */
export type CodeWork = { commits: number; releases: number }

/** Os dias em que algo andou. Antes de `history.since` o app não leu, e por isso não aparece nada. */
export function workByDay({ history }: Pick<Repo, 'history'>, timeZone: string): Map<string, CodeWork> {
  const days = new Map<string, CodeWork>()
  for (const kind of ['commits', 'releases'] as const)
    for (const seconds of history[kind]) {
      const day = localDateKey(new Date(seconds * 1000), timeZone)
      const work = days.get(day) ?? { commits: 0, releases: 0 }
      days.set(day, { ...work, [kind]: work[kind] + 1 })
    }
  return days
}

/** "8 commits, 2 publicações". */
export const workText = ({ commits, releases }: CodeWork) =>
  [commits && count(commits, 'commit', 'commits'), releases && count(releases, 'publicação', 'publicações')]
    .filter(Boolean)
    .join(', ')

// Endereços ---------------------------------------------------------------------------------------

const GITHUB = 'https://github.com'
type Named = Pick<Repo, 'full_name' | 'branch'>

export const repoUrl = ({ full_name }: Pick<Repo, 'full_name'>) => `${GITHUB}/${full_name}`
export const pullUrl = (repo: Named, number: number) => `${repoUrl(repo)}/pull/${number}`
const commitsUrl = (repo: Named, sha: string) => `${repoUrl(repo)}/commits/${encodeURIComponent(sha)}`

/** "ana/loja" num link do GitHub. Página de pessoa, busca e afins não são repositório. */
export function repoInLink(url: string): string | null {
  const [, owner, name] =
    /^https?:\/\/(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#]|$)/i.exec(url) ?? []
  if (!owner || !name || /^(orgs|settings|topics|search|sponsors|marketplace|features|apps)$/i.test(owner))
    return null
  return `${owner}/${name}`
}

// A fita ------------------------------------------------------------------------------------------

/**
 * Uma faixa da fita: uma publicação; o que já entrou e ainda não foi ao ar; ou, num repositório que não
 * publica, um dia de commits.
 */
export type Band = {
  key: string
  state: Release['state'] | 'ahead' | 'day'
  at: string
  day: string
  tries: number
  /** Do mais novo ao mais velho. */
  commits: Commit[]
  url: string
}

export const publishes = (repo: Repo) => repo.environment !== null

const failureUrl = (repo: Repo, release: Release) => release.log ?? `${repoUrl(repo)}/deployments`

export function bandsOf(repo: Repo, clock: Clock): Band[] {
  const [newest] = repo.ahead
  if (!publishes(repo)) {
    const days = new Map<string, Commit[]>()
    for (const commit of repo.ahead) {
      const day = dayOf(commit.at, clock)
      days.set(day, [...(days.get(day) ?? []), commit])
    }
    return [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([day, commits]) => {
        const [last] = commits
        if (!last) return []
        return {
          key: day,
          state: 'day',
          at: last.at,
          day,
          tries: 1,
          commits,
          url: commitsUrl(repo, last.sha),
        }
      })
  }
  const bands = repo.releases.map((release): Band => ({
    key: `${release.id}`,
    state: release.state,
    at: release.at,
    day: dayOf(release.at, clock),
    tries: release.tries,
    commits: release.commits,
    url: release.state === 'failed' ? failureUrl(repo, release) : commitsUrl(repo, release.sha),
  }))
  if (newest)
    bands.push({
      key: 'ahead',
      state: 'ahead',
      at: newest.at,
      day: dayOf(newest.at, clock),
      tries: 1,
      commits: repo.ahead,
      url: commitsUrl(repo, newest.sha),
    })
  // Publicar de novo o mesmo código não tem traço para mostrar: a frase de cima conta.
  return bands.filter((band) => band.commits.length > 0)
}

/** Quantas faixas cabem sem apertar. */
export const bandsThatFit = (width: number) => Math.max(3, Math.min(9, Math.floor((width - 16) / 55)))

/** Mais alto quanto mais linhas; a raiz deixa o pequeno ainda à vista. Em % da fita. */
export const strokeHeight = ({ add, del }: Commit) =>
  Math.round(Math.min(88, 12 + Math.sqrt(add + del) * 3.9))

/** Debaixo da faixa, abaixo do dia. */
export function bandMark({ state, at }: Band, clock: Clock): string {
  if (state === 'live') return 'no ar'
  if (state === 'running') return 'publicando'
  if (state === 'failed') return '! falhou'
  return state === 'ahead' ? 'a publicar' : timeOf(at, clock)
}

const attempt = (tries: number) => (tries === 2 ? 'segunda' : tries === 3 ? 'terceira' : `${tries}ª`)
const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** O nome da faixa escolhida e o que dizer dela ao lado. */
export function bandTitle(band: Band, clock: Clock): { title: string; side: string; late: boolean } {
  const { state, tries, commits, day } = band
  const total = count(commits.length, 'commit', 'commits')
  return {
    title: state === 'day' ? capital(dayWord(day, clock.today)) : capital(momentWords(band.at, clock)),
    side:
      state === 'failed'
        ? '! Não publicou'
        : state === 'running'
          ? 'Publicando'
          : state === 'ahead'
            ? `${total}, a publicar`
            : tries > 1
              ? `Na ${attempt(tries)} tentativa`
              : total,
    late: state === 'failed',
  }
}

// O que está no ar ----------------------------------------------------------------------------------

export const liveOf = (repo: Repo) => repo.releases.find((one) => one.state === 'live')
/** A última tentativa, se ela não foi ao ar. Sem acesso ao repositório, o app não sabe mais dizer. */
export const failureOf = (repo: Repo | undefined) => {
  const last = repo?.lost_at ? undefined : repo?.releases.at(-1)
  return last?.state === 'failed' ? last : undefined
}
/** Há uma publicação ou um teste acontecendo agora. */
export const isMoving = ({ releases, pulls }: Repo) =>
  releases.some((one) => one.state === 'running') ||
  pulls.some((one) => one.checks.some((check) => check.state === 'run'))

export type Said = {
  title: string
  note: string
  /** A placa. Nulo: este repositório não publica, e não há placa. */
  lit: boolean | null
  plaque: { text: string; late: boolean } | null
  action: { label: string; url: string } | null
}

export function sayCode(repo: Repo, clock: Clock): Said {
  const site = repo.site_url ? { label: 'Abrir o site', url: repo.site_url } : null
  const [newest] = repo.ahead
  if (!publishes(repo))
    return {
      title: newest ? `Último commit ${atWords(newest.at, clock)}` : 'Nenhum commit ainda',
      note: newest
        ? 'Este repositório não publica um site. A fita junta os commits de cada dia.'
        : 'O primeiro aparece aqui assim que chegar ao GitHub.',
      lit: null,
      plaque: null,
      action: null,
    }
  const live = liveOf(repo)
  const last = repo.releases.at(-1)
  const meanwhile = live && `o site segue no ar com a versão de ${momentWords(live.at, clock)}.`
  if (last?.state === 'running') {
    const ago = agoWords(last.at, clock)
    return {
      title: live ? 'Publicando a última mudança' : 'Publicando pela primeira vez',
      note: `Começou ${ago}.${meanwhile ? ` Enquanto isso, ${meanwhile}` : ''}`,
      lit: Boolean(live),
      plaque: { text: `Publicando ${ago}`, late: false },
      action: live ? site : null,
    }
  }
  if (last?.state === 'failed')
    return {
      title: live ? 'A última publicação falhou' : 'A publicação falhou',
      note: meanwhile ? capital(meanwhile) : 'Ainda não há uma versão no ar.',
      lit: Boolean(live),
      plaque: { text: `! Falhou ${atWords(last.at, clock)}`, late: true },
      action: { label: 'Ver o erro', url: failureUrl(repo, last) },
    }
  if (!live)
    return {
      title: 'Nada no ar ainda',
      note: 'A primeira publicação acende a placa.',
      lit: false,
      plaque: null,
      action: null,
    }
  const today = dayOf(live.at, clock) === clock.today
  const waiting = repo.ahead.length
  return {
    title: `No ar desde ${today ? `as ${timeOf(live.at, clock)}` : momentWords(live.at, clock)}`,
    note: waiting
      ? `${count(waiting, 'mudança ainda não foi', 'mudanças ainda não foram')} ao ar.`
      : `Tudo o que entrou já está publicado.${live.tries > 1 ? ` Foi na ${attempt(live.tries)} tentativa.` : ''}`,
    lit: true,
    plaque: null,
    action: site,
  }
}

/** Ao lado do nome da aba. */
export function codeBadge(repo: Repo | undefined): { text: string; late: boolean } | null {
  if (!repo) return null
  if (repo.lost_at) return { text: '! sem acesso', late: true }
  if (failureOf(repo)) return { text: '! falhou', late: true }
  return repo.pulls.length ? { text: count(repo.pulls.length, 'PR', 'PRs'), late: false } : null
}

// PRs ---------------------------------------------------------------------------------------------

/** Pronto há tantos dias sem entrar vira aviso. */
export const IDLE_DAYS = 7

export type PullLook = {
  /** `plain`: aberto, sem teste nenhum para dizer se pode entrar. */
  kind: 'ready' | 'idle' | 'running' | 'failed' | 'draft' | 'plain'
  passed: number
  total: number
  text: string
}

export function lookAt(pull: Pull, clock: Clock): PullLook {
  const total = pull.checks.length
  const passed = pull.checks.filter((one) => one.state === 'ok').length
  const failed = pull.checks.filter((one) => one.state === 'fail')
  const look = (kind: PullLook['kind'], text: string): PullLook => ({ kind, passed, total, text })
  if (pull.draft) return look('draft', 'Rascunho')
  const [first] = failed
  if (first)
    return look(
      'failed',
      failed.length > 1 ? `! Falhou em ${failed.length} testes` : `! Falhou em ${first.name}`,
    )
  if (pull.conflict) return look('failed', '! Em conflito')
  if (passed < total) return look('running', passedText(passed, total))
  const days = daysBetween(dayOf(pull.since, clock), clock.today)
  if (days >= IDLE_DAYS) return look('idle', `! Parado há ${days} dias`)
  return total ? look('ready', '✓ Pronto para entrar') : look('plain', 'Sem testes')
}
const passedText = (passed: number, total: number) =>
  `${passed} de ${count(total, 'teste passou', 'testes passaram')}`

/** "Aberto hoje", "Aberto há 5 dias". */
export function openedText(pull: Pull, clock: Clock): string {
  const days = daysBetween(dayOf(pull.at, clock), clock.today)
  return days <= 0 ? 'Aberto hoje' : days === 1 ? 'Aberto ontem' : `Aberto há ${days} dias`
}

const TURN: Record<PullLook['kind'], number> = {
  ready: 0,
  running: 0,
  failed: 0,
  plain: 0,
  idle: 1,
  draft: 2,
}
/** O mais antigo primeiro; os parados depois, os rascunhos no fim. */
export const inLine = (pulls: Pull[], clock: Clock): { pull: Pull; look: PullLook }[] =>
  pulls
    .map((pull) => ({ pull, look: lookAt(pull, clock) }))
    .sort((a, b) => TURN[a.look.kind] - TURN[b.look.kind] || a.pull.number - b.pull.number)

/** As primeiras viram cassete, menos os rascunhos; o resto fica em pé, só com a lombada. */
export function shelve(line: { pull: Pull; look: PullLook }[], cassettes: number) {
  const front = line.filter((one) => one.look.kind !== 'draft').slice(0, cassettes)
  return { front, rest: line.filter((one) => !front.includes(one)) }
}

/** O PR no cartão da tarefa ligada a ele: "PR 32, 4 testes passaram". */
export function pullNote(repo: Repo, number: number): PullNote {
  const text = `PR ${number}`
  const open = repo.pulls.find((one) => one.number === number)
  if (open) {
    const passed = open.checks.filter((one) => one.state === 'ok').length
    const failed = open.checks.some((one) => one.state === 'fail')
    if (failed || open.conflict)
      return { text, state: failed ? '! teste falhou' : '! em conflito', late: true }
    if (open.draft) return { text, state: 'rascunho', late: false }
    if (!open.checks.length) return { text, late: false }
    const all = passed === open.checks.length
    return {
      text,
      state: all ? count(passed, 'teste passou', 'testes passaram') : passedText(passed, open.checks.length),
      late: false,
    }
  }
  const merged = repo.merged.find((one) => one.number === number)
  if (!merged) return { text, late: false }
  return { text, state: publishes(repo) ? (merged.live_at ? 'no ar' : 'a publicar') : 'entrou', late: false }
}

/** O PR que foi ao ar com uma tarefa ainda aberta: a pessoa diz se ela está pronta. */
export type Question = { task: Task; number: number; words: string }

/** Uma pergunta por vez, da mais antiga à mais nova. */
export function questionOf(repo: Repo, tasks: Task[], clock: Clock): Question | null {
  const asked = repo.merged
    .flatMap(({ number, live_at }) => {
      const task = tasks.find((one) => one.pull_number === number)
      return live_at && task && !task.completed_at && !task.pull_answered ? [{ task, number, live_at }] : []
    })
    .sort((a, b) => Date.parse(a.live_at) - Date.parse(b.live_at))[0]
  if (!asked) return null
  const { task, number, live_at } = asked
  const verb = publishes(repo) ? 'foi ao ar' : 'entrou'
  return { task, number, words: `O PR ${number} ${verb} ${atWords(live_at, clock)}.` }
}
