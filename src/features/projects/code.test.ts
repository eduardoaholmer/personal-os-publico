import { describe, expect, it } from 'vitest'

import { type Task } from '@/features/tasks'

import {
  asRepo,
  type Band,
  bandMark,
  bandsOf,
  bandsThatFit,
  bandTitle,
  codeBadge,
  type Commit,
  inLine,
  lookAt,
  type Merged,
  type Pull,
  pullNote,
  questionOf,
  readWords,
  type Repo,
  repoInLink,
  sayCode,
  shelve,
  strokeHeight,
} from './code'

/** Segunda, 28 dez 2026, 16:33 em São Paulo. */
const clock = { now: new Date('2026-12-28T19:33:00Z'), today: '2026-12-28', timeZone: 'America/Sao_Paulo' }
/** Uma hora de São Paulo. */
const at = (day: string, time: string) => new Date(`2026-12-${day}T${time}:00-03:00`).toISOString()

const commit = (sha: string, when = at('28', '11:30')): Commit => ({
  sha,
  title: `Mudança ${sha}`,
  at: when,
  add: 10,
  del: 2,
})
type Release = Repo['releases'][number]
const release = (
  id: number,
  state: Release['state'],
  when: string,
  patch: Partial<Release> = {},
): Release => ({
  id,
  sha: `s${id}`,
  state,
  at: when,
  tries: 1,
  log: null,
  commits: [commit(`c${id}`, when)],
  ...patch,
})
const pull = (number: number, patch: Partial<Pull> = {}): Pull => ({
  number,
  title: `PR ${number}`,
  draft: false,
  conflict: false,
  at: at('27', '10:00'),
  commits: 1,
  files: 1,
  checks: [
    { name: 'Tipos', state: 'ok' },
    { name: 'Testes', state: 'ok' },
  ],
  since: at('27', '10:05'),
  ...patch,
})
const repo = (patch: Partial<Repo> = {}): Repo => ({
  id: 'r1',
  user_id: 'u1',
  project_id: 'p1',
  repo_id: 9,
  node_id: 'R_9',
  full_name: 'ana/loja',
  is_private: true,
  branch: 'main',
  site_url: 'https://loja.exemplo.com',
  environment: 'Production',
  releases: [release(1, 'past', at('26', '09:00')), release(2, 'live', at('27', '18:20'))],
  ahead: [],
  pulls: [],
  merged: [],
  history: { since: 0, commits: [], releases: [] },
  moved_at: null,
  read_at: at('28', '16:30'),
  lost_at: null,
  reading_at: null,
  read_again: false,
  created_at: at('01', '09:00'),
  updated_at: at('28', '16:30'),
  ...patch,
})
const states = (bands: Band[]) => bands.map((band) => `${band.state} ${band.commits.map((c) => c.sha)}`)

describe('o que está no ar', () => {
  it('no ar desde ontem, e desde hoje cedo', () => {
    expect(sayCode(repo(), clock)).toEqual({
      title: 'No ar desde ontem, 18:20',
      note: 'Tudo o que entrou já está publicado.',
      lit: true,
      plaque: null,
      action: { label: 'Abrir o site', url: 'https://loja.exemplo.com' },
    })
    const today = repo({ releases: [release(3, 'live', at('28', '11:35'), { tries: 2 })], site_url: null })
    expect(sayCode(today, clock)).toMatchObject({
      title: 'No ar desde as 11:35',
      note: 'Tudo o que entrou já está publicado. Foi na segunda tentativa.',
      action: null,
    })
  })

  it('o que entrou e não foi ao ar aparece na frase e numa faixa vazada', () => {
    const waiting = repo({ ahead: [commit('b'), commit('a')] })
    expect(sayCode(waiting, clock).note).toBe('2 mudanças ainda não foram ao ar.')
    expect(sayCode(repo({ ahead: [commit('a')] }), clock).note).toBe('1 mudança ainda não foi ao ar.')
    expect(states(bandsOf(waiting, clock))).toEqual(['past c1', 'live c2', 'ahead b,a'])
  })

  it('publicando: a placa segue acesa com a versão de antes', () => {
    const moving = repo({ releases: [...repo().releases, release(3, 'running', at('28', '16:31'))] })
    expect(sayCode(moving, clock)).toMatchObject({
      title: 'Publicando a última mudança',
      note: 'Começou há 2 min. Enquanto isso, o site segue no ar com a versão de ontem, 18:20.',
      lit: true,
      plaque: { text: 'Publicando há 2 min', late: false },
    })
  })

  it('publicando pela primeira vez, não há site para abrir', () => {
    const first = repo({ releases: [release(1, 'running', at('28', '16:33'))] })
    expect(sayCode(first, clock)).toMatchObject({
      title: 'Publicando pela primeira vez',
      note: 'Começou agora.',
      lit: false,
      action: null,
    })
  })

  it('falhou: diz a hora e leva ao erro', () => {
    const failed = release(3, 'failed', at('28', '15:05'), { log: 'https://vercel.com/erro' })
    const late = repo({ releases: [...repo().releases, failed] })
    expect(sayCode(late, clock)).toEqual({
      title: 'A última publicação falhou',
      note: 'O site segue no ar com a versão de ontem, 18:20.',
      lit: true,
      plaque: { text: '! Falhou às 15:05', late: true },
      action: { label: 'Ver o erro', url: 'https://vercel.com/erro' },
    })
    const alone = repo({ releases: [{ ...failed, log: null }] })
    expect(sayCode(alone, clock)).toMatchObject({
      note: 'Ainda não há uma versão no ar.',
      lit: false,
      action: { url: 'https://github.com/ana/loja/deployments' },
    })
  })

  it('sem publicação: não há placa, e a fita junta os commits por dia', () => {
    const quiet = repo({
      environment: null,
      site_url: null,
      releases: [],
      ahead: [
        commit('d', at('28', '09:00')),
        commit('c', at('27', '23:50')),
        commit('b', at('27', '08:00')),
        commit('a', at('20', '08:00')),
      ],
    })
    expect(sayCode(quiet, clock)).toMatchObject({ title: 'Último commit às 09:00', lit: null, action: null })
    expect(bandsOf(quiet, clock).map((band) => [band.day, band.commits.length])).toEqual([
      ['2026-12-20', 1],
      ['2026-12-27', 2],
      ['2026-12-28', 1],
    ])
    expect(sayCode({ ...quiet, ahead: [] }, clock).title).toBe('Nenhum commit ainda')
    expect(sayCode({ ...quiet, environment: 'Production', ahead: [] }, clock)).toMatchObject({
      title: 'Nada no ar ainda',
      lit: false,
    })
  })

  it('antes da primeira leitura, a contagem vem vazia', () => {
    const row = { ...repo(), history: {} } as unknown as Parameters<typeof asRepo>[0]
    expect(asRepo(row).history).toMatchObject({ commits: [], releases: [] })
  })
})

describe('a fita', () => {
  it('publicar de novo o mesmo código não vira faixa', () => {
    const again = repo({
      releases: [...repo().releases, release(3, 'past', at('28', '10:00'), { commits: [] })],
    })
    expect(states(bandsOf(again, clock))).toEqual(['past c1', 'live c2'])
  })

  it('cabe de 3 a 9 faixas', () => {
    expect([0, 341, 738, 2000].map(bandsThatFit)).toEqual([3, 5, 9, 9])
  })

  it('o traço cresce com as linhas, sem sumir nem estourar', () => {
    const height = (add: number, del = 0) => strokeHeight({ ...commit('x'), add, del })
    expect([height(0), height(40, 9), height(9000)]).toEqual([12, 39, 88])
  })

  it('diz o que cada faixa é', () => {
    const band = (patch: Partial<Band>): Band => ({
      key: 'k',
      state: 'past',
      at: at('27', '18:20'),
      day: '2026-12-27',
      tries: 1,
      commits: [commit('a'), commit('b')],
      url: '',
      ...patch,
    })
    expect(bandMark(band({}), clock)).toBe('18:20')
    expect(bandMark(band({ state: 'live' }), clock)).toBe('no ar')
    expect(bandTitle(band({}), clock)).toEqual({ title: 'Ontem, 18:20', side: '2 commits', late: false })
    expect(bandTitle(band({ tries: 3 }), clock).side).toBe('Na terceira tentativa')
    expect(bandTitle(band({ state: 'failed' }), clock)).toMatchObject({ side: '! Não publicou', late: true })
    expect(bandTitle(band({ state: 'day', day: '2026-12-03' }), clock).title).toBe('3 dez')
  })
})

describe('PRs', () => {
  const say = (patch: Partial<Pull>) => lookAt(pull(1, patch), clock).text

  it('uma palavra para cada situação', () => {
    expect(say({})).toBe('✓ Pronto para entrar')
    expect(say({ draft: true, conflict: true })).toBe('Rascunho')
    expect(say({ conflict: true })).toBe('! Em conflito')
    expect(say({ checks: [] })).toBe('Sem testes')
    expect(say({ since: at('21', '23:00') })).toBe('! Parado há 7 dias')
    expect(say({ since: at('22', '01:00') })).toBe('✓ Pronto para entrar')
    const checks = (...list: Pull['checks'][number]['state'][]) =>
      list.map((state, i) => ({ name: `Parte ${i + 1}`, state }))
    expect(say({ checks: checks('ok', 'run', 'run') })).toBe('1 de 3 testes passaram')
    expect(say({ checks: checks('ok', 'run', 'fail') })).toBe('! Falhou em Parte 3')
    expect(say({ checks: checks('fail', 'run', 'fail') })).toBe('! Falhou em 2 testes')
  })

  it('em ordem de chegada, com os parados e os rascunhos no fim', () => {
    const line = inLine(
      [pull(30, { draft: true }), pull(27, { since: at('10', '10:00') }), pull(32), pull(31)],
      clock,
    )
    expect(line.map((one) => one.pull.number)).toEqual([31, 32, 27, 30])
    const { front, rest } = shelve(line, 2)
    expect([front, rest].map((list) => list.map((one) => one.pull.number))).toEqual([
      [31, 32],
      [27, 30],
    ])
    expect(shelve(inLine([pull(30, { draft: true })], clock), 2).front).toEqual([])
  })

  it('no cartão da tarefa ligada', () => {
    const merged = (live_at: string | null): Merged[] => [
      { number: 7, title: 'x', at: at('28', '11:30'), live_at },
    ]
    expect(pullNote(repo({ pulls: [pull(7)] }), 7)).toEqual({
      text: 'PR 7',
      state: '2 testes passaram',
      late: false,
    })
    const failing = pull(7, { checks: [{ name: 'Tipos', state: 'fail' }] })
    expect(pullNote(repo({ pulls: [failing] }), 7)).toMatchObject({ state: '! teste falhou', late: true })
    expect(pullNote(repo({ merged: merged(at('28', '11:35')) }), 7).state).toBe('no ar')
    expect(pullNote(repo({ merged: merged(null) }), 7).state).toBe('a publicar')
    expect(pullNote(repo(), 7)).toEqual({ text: 'PR 7', late: false })
  })

  it('pergunta só do que foi ao ar com a tarefa aberta, uma por vez', () => {
    const task = (id: string, patch: Partial<Task>) =>
      ({ id, title: id, completed_at: null, pull_number: null, pull_answered: false, ...patch }) as Task
    const merged = (number: number, live_at: string | null): Merged => ({
      number,
      title: '',
      at: at('28', '08:00'),
      live_at,
    })
    const shipped = repo({
      merged: [
        merged(34, at('28', '15:00')),
        merged(33, null),
        merged(32, at('28', '11:35')),
        merged(31, at('27', '09:00')),
        merged(30, at('26', '09:00')),
        merged(29, at('25', '09:00')),
      ],
    })
    const tasks = [
      task('a', { pull_number: 34 }),
      task('b', { pull_number: 33 }),
      task('c', { pull_number: 32 }),
      task('d', { pull_number: 31, completed_at: at('27', '10:00') }),
      task('e', { pull_number: 30, pull_answered: true }),
    ]
    expect(questionOf(shipped, tasks, clock)).toMatchObject({
      number: 32,
      words: 'O PR 32 foi ao ar às 11:35.',
      task: { id: 'c' },
    })
    expect(questionOf({ ...shipped, environment: null }, tasks, clock)?.words).toBe(
      'O PR 32 entrou às 11:35.',
    )
    expect(questionOf(shipped, tasks.slice(1, 2), clock)).toBeNull()
  })
})

describe('ao redor', () => {
  it('ao lado do nome da aba', () => {
    expect(codeBadge(undefined)).toBeNull()
    expect(codeBadge(repo())).toBeNull()
    expect(codeBadge(repo({ pulls: [pull(1)] }))).toEqual({ text: '1 PR', late: false })
    const failed = repo({ releases: [release(3, 'failed', at('28', '15:05'))], pulls: [pull(1)] })
    expect(codeBadge(failed)).toEqual({ text: '! falhou', late: true })
    expect(codeBadge({ ...failed, lost_at: at('28', '12:00') })?.text).toBe('! sem acesso')
  })

  it('quando leu', () => {
    const read = (day: string, time: string, online = true) => readWords(at(day, time), clock, online)
    expect(read('28', '16:33')).toBe('Lido agora')
    expect(read('28', '16:32')).toBe('Lido há 1 minuto')
    expect(read('28', '14:00')).toBe('Lido há 2 h')
    expect(read('26', '14:00')).toBe('Lido 26 dez, 14:00')
    expect(read('28', '09:00', false)).toBe('Como estava às 09:00')
    expect(read('27', '09:00', false)).toBe('Como estava ontem, 09:00')
  })

  it('acha o repositório num link', () => {
    expect(repoInLink('https://github.com/ana/loja')).toBe('ana/loja')
    expect(repoInLink('https://www.github.com/ana/loja.site.git')).toBe('ana/loja.site')
    expect(repoInLink('https://github.com/ana/loja/pull/3?w=1#x')).toBe('ana/loja')
    expect(repoInLink('https://github.com/ana')).toBeNull()
    expect(repoInLink('https://github.com/orgs/ana')).toBeNull()
    expect(repoInLink('https://exemplo.com/github.com/ana/loja')).toBeNull()
  })
})
