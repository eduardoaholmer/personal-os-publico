// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { at, commit, deployment, pull, repo, run } from './fixtures.ts'
import { extendHistory, placeOf, snapshotOf } from './snapshot.ts'

const NOW = Date.parse(at('15:00'))
const view = (node: ReturnType<typeof repo>, place: string | null = 'Production', now = NOW) =>
  snapshotOf(node, place, now)
const tape = (node: ReturnType<typeof repo>, now = NOW) =>
  view(node, 'Production', now).releases.map(
    ({ state, tries, commits }) => `${state} ${tries}: ${commits.map((one) => one.sha).join(' ')}`,
  )

// a ← b ← c ← d ← e, na ordem em que entraram.
const LINE = [
  commit('e', '14:00', ['d']),
  commit('d', '13:00', ['c']),
  commit('c', '12:00', ['b']),
  commit('b', '11:00', ['a']),
  commit('a', '10:00', []),
]

describe('o que cada publicação levou', () => {
  it('separa os commits por publicação, da mais velha à que está no ar', () => {
    const node = repo(LINE, [
      deployment(2, 'e', '14:01', [['SUCCESS', '14:05']]),
      deployment(1, 'b', '11:01', [
        ['SUCCESS', '11:05'],
        ['INACTIVE', '14:05'],
      ]),
    ])
    expect(tape(node)).toEqual(['past 1: b a', 'live 1: e d c'])
    // Outra tomou o lugar dela: a hora continua sendo a de quando foi ao ar.
    expect(view(node).releases[0]?.at).toBe(at('11:05'))
    expect(view(node).ahead).toEqual([])
    expect(view(node).site_url).toBe('https://site-2.test')
  })

  it('a que falhou vira tentativa da próxima que deu certo', () => {
    const node = repo(LINE, [
      deployment(1, 'a', '10:01', [['SUCCESS', '10:05']]),
      deployment(2, 'c', '12:01', [['FAILURE', '12:03']]),
      deployment(3, 'd', '13:01', [['ERROR', '13:03']]),
      deployment(4, 'e', '14:01', [['SUCCESS', '14:05']]),
    ])
    expect(tape(node)).toEqual(['past 1: a', 'live 3: e d c b'])
  })

  it('mostra a falha que ainda vale, com o que ficou de fora', () => {
    const node = repo(LINE, [
      deployment(1, 'c', '12:01', [['SUCCESS', '12:05']]),
      deployment(2, 'd', '13:01', [
        ['IN_PROGRESS', '13:01'],
        ['FAILURE', '13:05'],
      ]),
    ])
    expect(tape(node)).toEqual(['live 1: c b a', 'failed 1: d'])
    expect(view(node).releases[1]).toMatchObject({ at: at('13:05'), log: 'https://log.test/2' })
    // O último commit entrou depois da falha e ainda não tentou publicar.
    expect(view(node).ahead.map((one) => one.sha)).toEqual(['e'])
  })

  it('publicando agora, a falha de antes some e conta como tentativa', () => {
    const node = repo(LINE, [
      deployment(1, 'c', '12:01', [['SUCCESS', '12:05']]),
      deployment(2, 'd', '13:01', [['FAILURE', '13:05']]),
      deployment(3, 'e', '14:01', [['IN_PROGRESS', '14:02']]),
    ])
    expect(tape(node)).toEqual(['live 1: c b a', 'running 2: e d'])
    expect(view(node).releases[1]?.at).toBe(at('14:01'))
  })

  it('sem resposta há horas ou cancelada, não está publicando', () => {
    const stuck = repo(LINE, [
      deployment(1, 'd', '09:01', [['SUCCESS', '09:05']]),
      deployment(2, 'e', '09:10', []),
    ])
    expect(tape(stuck)).toEqual(['live 1: d c b a'])
    expect(view(stuck).ahead.map((one) => one.sha)).toEqual(['e'])
    expect(tape(stuck, Date.parse(at('09:20')))).toEqual(['live 1: d c b a', 'running 1: e'])
    const cancelled = repo(LINE, [
      deployment(1, 'd', '13:01', [['SUCCESS', '13:05']]),
      deployment(2, 'e', '14:01', [['INACTIVE', '14:02']]),
    ])
    expect(tape(cancelled)).toEqual(['live 1: d c b a'])
  })

  it('publicar de novo o mesmo código não muda a data', () => {
    const node = repo(LINE, [
      deployment(1, 'e', '14:01', [['SUCCESS', '14:05']]),
      deployment(2, 'e', '14:30', [['SUCCESS', '14:35']]),
    ])
    expect(tape(node)).toEqual(['live 1: e d c b a'])
    expect(view(node).releases[0]?.at).toBe(at('14:05'))
  })

  it('voltar para uma versão antiga deixa o resto fora do ar', () => {
    const node = repo(LINE, [
      deployment(1, 'b', '11:01', [['SUCCESS', '11:05']]),
      deployment(2, 'e', '14:01', [['SUCCESS', '14:05']]),
      deployment(3, 'b', '14:30', [['SUCCESS', '14:35']]),
    ])
    expect(tape(node)).toEqual(['live 1: b a', 'past 1: e d c'])
    expect(view(node).ahead.map((one) => one.sha)).toEqual(['e', 'd', 'c'])
  })

  it('segue os ramos, e não as datas; o commit que só junta um PR fica de fora', () => {
    // "x" nasceu antes de "b" ir ao ar, mas só entrou com a mesclagem "m".
    const merged = [
      commit('m', '14:00', ['b', 'x']),
      commit('b', '11:00', ['a']),
      commit('x', '10:30', ['a']),
      commit('a', '10:00', []),
    ]
    const node = repo(
      merged,
      [
        deployment(1, 'b', '11:01', [['SUCCESS', '11:05']]),
        deployment(2, 'm', '14:01', [['SUCCESS', '14:05']]),
      ],
      {
        merged: {
          nodes: [{ number: 31, title: 'X', mergedAt: at('14:00'), mergeCommit: { oid: 'm' } }],
        },
      },
    )
    expect(tape(node)).toEqual(['past 1: b a', 'live 1: x'])
    expect(view(node).merged).toEqual([{ number: 31, title: 'X', at: at('14:00'), live_at: at('14:05') }])
  })

  it('com o histórico cortado, a mais antiga sai: ela juntaria tudo o que veio antes', () => {
    const many = Array.from({ length: 100 }, (_, i) =>
      commit(`c${100 - i}`, '10:00', i === 99 ? ['velho'] : [`c${99 - i}`]),
    )
    const both = [
      deployment(1, 'c50', '11:00', [['SUCCESS', '11:05']]),
      deployment(2, 'c100', '12:00', [['SUCCESS', '12:05']]),
    ]
    const node = repo(many, both, {
      merged: { nodes: [{ number: 1, title: 'x', mergedAt: at('09:00'), mergeCommit: { oid: 'c10' } }] },
    })
    const { releases, merged } = view(node)
    expect(releases).toHaveLength(1)
    expect(releases[0]?.commits).toHaveLength(50)
    expect(merged[0]?.live_at).toBeNull()
  })

  it('no ar há mais de cem commits: a placa continua acesa', () => {
    const node = repo(LINE, [deployment(1, 'sumido', '09:00', [['SUCCESS', '09:05']])])
    expect(tape(node)).toEqual(['live 1: '])
    expect(view(node).ahead).toHaveLength(5)
  })

  it('repositório que não publica guarda os commits soltos e os PRs na data em que entraram', () => {
    const node = repo(LINE, [], {
      merged: { nodes: [{ number: 4, title: 'Y', mergedAt: at('13:00'), mergeCommit: { oid: 'd' } }] },
    })
    const shot = view(node, null)
    expect(shot.releases).toEqual([])
    expect(shot.ahead).toHaveLength(5)
    expect(shot.merged[0]?.live_at).toBe(at('13:00'))
    expect(shot.site_url).toBeNull()
    expect(shot.moved_at).toBe(at('14:00'))
  })

  it('repositório vazio não quebra', () => {
    expect(view(repo([], []), null)).toMatchObject({ branch: null, releases: [], ahead: [], moved_at: null })
  })

  it('o endereço do site é o que a pessoa pôs no GitHub, e só se for uma página', () => {
    const live = [deployment(1, 'e', '14:01', [['SUCCESS', '14:05']])]
    expect(view(repo(LINE, live, { homepageUrl: 'https://loja.test' })).site_url).toBe('https://loja.test')
    expect(view(repo(LINE, live, { homepageUrl: 'javascript:alert(1)' })).site_url).toBe(
      'https://site-1.test',
    )
  })
})

describe('onde ele publica', () => {
  const places = (...names: string[]) =>
    repo(
      [],
      names.map((name, i) => deployment(i, 'a', '10:00', [], name)),
    )
  it('reconhece produção e ignora as prévias', () => {
    expect(placeOf(places('Preview', 'Production', 'Preview – loja'), null)).toBe('Production')
    expect(placeOf(places('Preview', 'staging'), null)).toBeNull()
    expect(placeOf(places('github-pages'), null)).toBe('github-pages')
  })
  it('com dois, fica no que publica mais, e não troca depois', () => {
    const two = places('Production – site', 'Production – loja', 'Production – loja')
    expect(placeOf(two, null)).toBe('Production – loja')
    expect(placeOf(two, 'Production – site')).toBe('Production – site')
    expect(placeOf(places('Preview'), 'Production')).toBe('Production')
  })
})

describe('os PRs abertos', () => {
  const only = (checks: Parameters<typeof pull>[1]) =>
    view(repo(LINE, [], { open: { nodes: [pull(32, checks)] } })).pulls[0]

  it('conta os testes: passou, falhou, rodando; o pulado não entra', () => {
    const one = only([
      run('Testes', 'FAILURE'),
      run('Tipos', 'SUCCESS'),
      run('Site', 'NEUTRAL'),
      run('Lento', null),
      run('Pulado', 'SKIPPED'),
      { __typename: 'StatusContext', context: 'Vercel', state: 'PENDING', createdAt: at('12:00') },
    ])
    expect(one?.checks).toEqual([
      { name: 'Lento', state: 'run' },
      { name: 'Site', state: 'ok' },
      { name: 'Testes', state: 'fail' },
      { name: 'Tipos', state: 'ok' },
      { name: 'Vercel', state: 'run' },
    ])
    expect(one).toMatchObject({ number: 32, commits: 4, files: 6, draft: false })
  })

  it('rodou de novo, vale o último', () => {
    expect(only([run('Testes', 'FAILURE', '11:00'), run('Testes', 'SUCCESS', '12:00')])?.checks).toEqual([
      { name: 'Testes', state: 'ok' },
    ])
    expect(only([run('Testes', 'SUCCESS', '12:00'), run('Testes', 'FAILURE', '11:00')])?.checks).toEqual([
      { name: 'Testes', state: 'ok' },
    ])
    expect(only([run('Testes', null, '12:00'), run('Testes', 'FAILURE', '11:00')])?.checks).toEqual([
      { name: 'Testes', state: 'run' },
    ])
  })

  it('diz quando está em conflito com o ramo principal', () => {
    const node = repo(LINE, [], { open: { nodes: [pull(1, []), pull(2, [], { mergeable: 'CONFLICTING' })] } })
    expect(view(node).pulls.map((one) => one.conflict)).toEqual([false, true])
  })

  it('está assim desde o último teste ou, sem testes, desde o último commit', () => {
    expect(only([run('Testes', 'SUCCESS', '12:30')])?.since).toBe(at('12:30'))
    expect(only([])?.since).toBe(at('10:00'))
  })
})

describe('a conta das semanas', () => {
  const sec = (time: string, day?: number) => Date.parse(at(time, day)) / 1000

  it('troca o pedaço que leu de novo e guarda o que veio antes', () => {
    const old = {
      since: sec('00:00', 1),
      commits: [sec('10:00', 2), sec('10:00', 20), sec('10:00', 20)],
      releases: [sec('11:00', 2), sec('11:00', 20)],
    }
    const next = extendHistory(
      old,
      { from: sec('00:00', 20), commits: [sec('12:00'), sec('10:00', 20)], releases: [sec('13:00')] },
      NOW,
    )
    expect(next).toEqual({
      since: old.since,
      commits: [sec('10:00', 2), sec('10:00', 20), sec('12:00')],
      releases: [...old.releases, sec('13:00')],
    })
  })

  it('esquece o que passou de dois meses', () => {
    const later = NOW + 50 * 86_400_000
    const next = extendHistory(
      { since: sec('00:00', 1), commits: [sec('10:00', 2), sec('10:00', 20)], releases: [] },
      { from: sec('12:00'), commits: [], releases: [] },
      later,
    )
    expect(next.commits).toEqual([sec('10:00', 20)])
    expect(next.since).toBe(later / 1000 - 60 * 86_400)
  })
})
