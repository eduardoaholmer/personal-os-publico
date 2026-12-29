import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { addMilestone, addTask, seedCalendar, wideScreen } from '@/test/calendar-fixtures'
import { addRepo, commitRow, pullRow, releaseRow } from '@/test/code-fixtures'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  auth: {
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      h.listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: async () => ({ error: null }),
  },
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))

const nav = vi.hoisted(() => ({ goTo: vi.fn(), postTo: vi.fn() }))
vi.mock('@/lib/browser', () => nav)

/** Quarta, 23 dez 2026, 15:00 em São Paulo. */
const NOW = new Date('2026-12-23T18:00:00Z')
/** Uma hora de São Paulo em dezembro. */
const at = (day: string, time: string) => new Date(`2026-12-${day}T${time}:00-03:00`).toISOString()
const seconds = (day: string, time: string) => Date.parse(at(day, time)) / 1000

let restore = () => {}

function render(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}
async function open(view = '?ver=codigo') {
  const app = render(`/projetos/p1${view}`)
  await screen.findByRole('heading', { level: 1, name: 'Site novo' }, { timeout: 4000 })
  return app
}
const region = (name: string) => screen.findByRole('region', { name }, { timeout: 4000 })
const task = (id: unknown) => h.db.tables.tasks?.find((row) => row.id === id)
const called = (name: string) => h.db.calls.filter((call) => call.table === name)

const github = (value: { connected: boolean; account: string | null; app_url: string | null }) => {
  h.db.rpc.github_status = () => value
}
const CONNECTED = { connected: true, account: 'ana', app_url: 'https://github.com/settings/apps/app-da-ana' }

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  restore = wideScreen()
  h.db = createFakeDb()
  seedCalendar(h.db)
  for (const table of ['notes', 'note_folders', 'entity_links', 'project_decisions', 'project_files'])
    h.db.tables[table] = []
  for (const table of ['workouts', 'workout_sessions', 'habits', 'habit_logs', 'goals', 'study_courses'])
    h.db.tables[table] = []
  h.db.tables.study_sessions = []
  h.db.tables.project_repos = []
  addMilestone(h.db, { name: 'No ar', due_on: '2026-12-28' })
  github({ connected: false, account: null, app_url: null })
  h.db.functions['github/refresh'] = () => ({ read: 0 })
  nav.goTo.mockReset()
  nav.postTo.mockReset()
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useWorkspaceFilterStore.setState({ filter: 'all' })
})
afterEach(() => {
  restore()
  vi.useRealTimers()
})

describe('ligar o GitHub', () => {
  it('na primeira vez, leva junto o pedido de registro do app e volta para o projeto', async () => {
    h.db.functions['github/start'] = () => ({ url: 'https://github.test/new?state=x', manifest: '{"a":1}' })
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar o GitHub' }))
    await waitFor(() =>
      expect(nav.postTo).toHaveBeenCalledWith('https://github.test/new?state=x', { manifest: '{"a":1}' }),
    )
    expect(called('fn:github/start')[0]?.payload).toEqual({
      returnTo: `${window.location.origin}/projetos/p1?ver=codigo`,
    })
    expect(screen.getByRole('button', { name: 'Abrindo o GitHub…' })).toBeDisabled()
  })

  it('quem voltou sem liberar nada vê o porquê, e o endereço fica limpo', async () => {
    const { router } = await open('?ver=codigo&github=erro&motivo=negado')
    expect(await screen.findByRole('alert')).toHaveTextContent('Nenhum repositório foi liberado.')
    await waitFor(() => expect(router.state.location.search).toBe('?ver=codigo'))
  })

  it('ligado, escolhe o repositório; o do link do projeto vem primeiro', async () => {
    github(CONNECTED)
    Object.assign(h.db.tables.projects?.[0] ?? {}, {
      links: [{ label: 'Código', url: 'https://github.com/ana/Site-novo' }],
    })
    h.db.functions['github/repos'] = () => ({
      repos: [
        { id: 1, name: 'ana/receitas', private: false, moved_at: at('22', '10:00') },
        { id: 9, name: 'ana/site-novo', private: true, moved_at: at('10', '10:00') },
      ],
    })
    h.db.functions['github/link'] = () => {
      addRepo(h.db, { releases: [releaseRow(1, 'live', at('23', '11:35'))] })
      return { ok: true }
    }
    await open()
    const list = await screen.findByRole('list', { name: 'Repositórios que o app alcança' })
    const [first, second] = within(list).getAllByRole('button')
    expect(first).toHaveTextContent('ana/site-novo')
    expect(first).toHaveTextContent('É o link que já está neste projeto')
    expect(second).toHaveTextContent('Público')
    expect(second).toHaveTextContent('mudou ontem')

    await userEvent.click(first as HTMLElement)
    expect(await screen.findByRole('heading', { name: 'No ar desde as 11:35' })).toBeInTheDocument()
    expect(called('fn:github/link')[0]?.payload).toEqual({ projectId: 'p1', repoId: 9 })
  })
})

describe('a aba Código', () => {
  it('diz o que está no ar, e tocar numa faixa mostra os commits dela', async () => {
    addRepo(h.db, {
      releases: [releaseRow(1, 'past', at('21', '09:00')), releaseRow(2, 'live', at('22', '18:20'))],
      ahead: [commitRow('b', at('23', '14:00'), 'Troca a fonte')],
    })
    await open()
    expect(await screen.findByRole('heading', { name: 'No ar desde ontem, 18:20' })).toBeInTheDocument()
    expect(screen.getByText('1 mudança ainda não foi ao ar.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Abrir o site/ })).toHaveAttribute(
      'href',
      'https://site.exemplo.test',
    )
    expect(screen.getByRole('img', { name: 'Placa acesa: no ar' })).toBeInTheDocument()

    const commits = await region('Commits da faixa escolhida')
    expect(within(commits).getByText('Troca a fonte')).toBeInTheDocument()
    expect(within(commits).queryByText('Mudança c1')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /21 dez/ }))
    expect(within(commits).getByText('Mudança c1')).toBeInTheDocument()
  })

  it('a publicação que falhou aparece na aba, na frase e no caminho para o erro', async () => {
    addRepo(h.db, {
      releases: [
        releaseRow(1, 'live', at('22', '18:20')),
        releaseRow(2, 'failed', at('23', '14:20'), {
          log: 'https://github.com/ana/site-novo/actions/runs/5',
        }),
      ],
    })
    await open()
    expect(await screen.findByRole('heading', { name: 'A última publicação falhou' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Código\s*! falhou/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('link', { name: /Ver o erro/ })[0]).toHaveAttribute(
      'href',
      'https://github.com/ana/site-novo/actions/runs/5',
    )
  })

  it('o PR abre um cartão com os testes; a tarefa se liga ali, e o aceite é no GitHub', async () => {
    const open_ = addTask(h.db, { project_id: 'p1', title: 'Calcular o frete' })
    const old = addTask(h.db, { project_id: 'p1', title: 'Outra', pull_number: 32, pull_answered: true })
    addRepo(h.db, {
      pulls: [
        pullRow(32, 'Frete pelo CEP', at('22', '10:00'), {
          checks: [
            { name: 'Tipos', state: 'ok' },
            { name: 'Testes', state: 'fail' },
          ],
        }),
      ],
    })
    await open()
    await userEvent.click(await screen.findByRole('button', { name: /^PR 32 Frete pelo CEP/ }))
    const card = await screen.findByRole('dialog')
    const tests = within(card).getByRole('list', { name: 'Testes' })
    expect(
      within(tests)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['✓Tipos Passou', '!Testes Falhou'])
    expect(within(card).getByRole('link', { name: /Abrir no GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/ana/site-novo/pull/32',
    )
    const linked = within(card).getByRole('combobox', { name: 'Tarefa ligada' })
    expect(linked).toHaveDisplayValue('Outra')
    await userEvent.selectOptions(linked, 'Calcular o frete')
    // Um PR tem uma tarefa só: a de antes se solta.
    await waitFor(() => expect(task(open_.id)).toMatchObject({ pull_number: 32, pull_answered: false }))
    expect(task(old.id)).toMatchObject({ pull_number: null, pull_answered: false })
  })
})

describe('quando o PR vai ao ar', () => {
  function shipped() {
    const linked = addTask(h.db, { project_id: 'p1', title: 'Ver a obra', status: 'doing', pull_number: 31 })
    addRepo(h.db, {
      releases: [releaseRow(1, 'live', at('23', '11:35'))],
      merged: [{ number: 31, live_at: at('23', '11:35') }],
    })
    return linked
  }

  it('pergunta, e só conclui se a pessoa disser', async () => {
    const linked = shipped()
    await open()
    const waiting = await region('Esperando para entrar')
    expect(await within(waiting).findByRole('status')).toHaveTextContent(/PR 31.*Ver a obra está pronta\?/)
    expect(task(linked.id)).toMatchObject({ status: 'doing', completed_at: null })
    await userEvent.click(within(waiting).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(task(linked.id)).toMatchObject({ status: 'done' }))
    expect(await screen.findByText('Concluída: Ver a obra')).toBeInTheDocument()
    expect(within(waiting).queryByRole('status')).not.toBeInTheDocument()
  })

  it('"Ainda não" deixa a tarefa aberta e não pergunta de novo; dá para desfazer', async () => {
    const linked = shipped()
    await open()
    const waiting = await region('Esperando para entrar')
    await userEvent.click(await within(waiting).findByRole('button', { name: 'Ainda não' }))
    await waitFor(() => expect(task(linked.id)).toMatchObject({ status: 'doing', pull_answered: true }))
    expect(within(waiting).queryByRole('button', { name: 'Concluir' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(await within(waiting).findByRole('button', { name: 'Concluir' })).toBeInTheDocument()
  })
})

describe('sem os dados', () => {
  it('se o banco não responder, explica e tenta de novo', async () => {
    addRepo(h.db, { releases: [releaseRow(1, 'live', at('23', '11:35'))] })
    let down = true
    Object.defineProperty(h.db.failNext, 'project_repos', {
      get: () => (down ? 'caiu' : undefined),
      set: () => {},
    })
    await open()
    const again = await screen.findByRole('button', { name: 'Tentar de novo' }, { timeout: 4000 })
    down = false
    await userEvent.click(again)
    expect(await screen.findByRole('heading', { name: 'No ar desde as 11:35' })).toBeInTheDocument()
  })

  it('sem acesso ao repositório, mostra a saída e não diz que falhou', async () => {
    addRepo(h.db, {
      lost_at: at('22', '10:00'),
      releases: [releaseRow(2, 'failed', at('22', '09:00'))],
    })
    await open()
    expect(await screen.findByRole('button', { name: /^Código\s*! sem acesso/ })).toBeInTheDocument()
    expect(called('fn:github/refresh')).toEqual([])
  })
})

describe('fora da aba', () => {
  const failing = () =>
    addRepo(h.db, {
      releases: [releaseRow(1, 'live', at('22', '18:20')), releaseRow(2, 'failed', at('23', '14:20'))],
      moved_at: at('23', '14:20'),
      history: {
        since: seconds('20', '00:00'),
        commits: [seconds('21', '10:00'), seconds('21', '11:00'), seconds('22', '18:00')],
        releases: [seconds('21', '12:00')],
      },
    })

  it('o cartão da tarefa diz como está o PR dela', async () => {
    addTask(h.db, { project_id: 'p1', title: 'Calcular o frete', status: 'doing', pull_number: 32 })
    addRepo(h.db, { pulls: [pullRow(32, 'Frete pelo CEP', at('22', '10:00'))] })
    await open('')
    expect(await screen.findByText('PR 32, 2 testes passaram')).toBeInTheDocument()
  })

  it('em Projetos, a linha avisa que não publicou', async () => {
    failing()
    render('/projetos')
    const list = await screen.findByRole('list', { name: 'Projetos abertos' }, { timeout: 4000 })
    expect(await within(list).findByText('! Não publicou')).toBeInTheDocument()
  })

  it('num projeto pausado, o aviso não esconde a situação', async () => {
    failing()
    Object.assign(h.db.tables.projects?.[0] ?? {}, { status: 'paused' })
    render('/projetos')
    const list = await screen.findByRole('list', { name: 'Projetos abertos' }, { timeout: 4000 })
    const note = (await within(list).findByText('! Não publicou')).parentElement
    expect(note).toHaveTextContent('Ⅱ Pausado · ! Não publicou')
  })

  it('o que anda no código conta como novidade do projeto', async () => {
    Object.assign(h.db.tables.projects?.[0] ?? {}, { created_at: at('01', '09:00') })
    for (const row of h.db.tables.milestones ?? []) row.created_at = at('01', '09:00')
    addRepo(h.db, { moved_at: at('22', '10:00') })
    render('/projetos')
    const list = await screen.findByRole('list', { name: 'Projetos abertos' }, { timeout: 4000 })
    await waitFor(() => expect(within(list).queryByText(/Sem novidade/)).not.toBeInTheDocument())
  })

  it('no Dashboard, "Vale olhar" leva à aba', async () => {
    failing()
    const { router } = render('/')
    const look = await region('Vale olhar')
    expect(within(look).getByText('Site novo não publicou')).toBeInTheDocument()
    expect(within(look).getByText('O site segue no ar com a versão de ontem, 18:20.')).toBeInTheDocument()
    await userEvent.click(within(look).getByRole('button', { name: 'Ver: Site novo não publicou' }))
    await waitFor(() =>
      expect(router.state.location).toMatchObject({ pathname: '/projetos/p1', search: '?ver=codigo' }),
    )
  })

  it('na Revisão, o dia conta os commits e as publicações', async () => {
    failing()
    render('/revisao?semana=esta')
    const day = await screen.findByRole(
      'button',
      { name: 'seg 21: 2 commits, 1 publicação em Site novo' },
      { timeout: 4000 },
    )
    await userEvent.click(day)
    expect(await screen.findByText('2 commits, 1 publicação')).toBeInTheDocument()
  })
})

describe('GitHub nas Preferências', () => {
  it('sem conexão, explica e leva ao GitHub', async () => {
    h.db.functions['github/start'] = () => ({ url: 'https://github.test/installations' })
    render('/preferencias')
    const card = await region('GitHub')
    await userEvent.click(await within(card).findByRole('button', { name: 'Conectar o GitHub' }))
    await waitFor(() => expect(nav.goTo).toHaveBeenCalledWith('https://github.test/installations'))
    expect(called('fn:github/start')[0]?.payload).toEqual({
      returnTo: `${window.location.origin}/preferencias`,
    })
    expect(within(card).queryByRole('link', { name: /Apagar o app/ })).not.toBeInTheDocument()
  })

  it('conectado, lista os repositórios de cada projeto e desconecta', async () => {
    github(CONNECTED)
    addRepo(h.db)
    h.db.functions['github/disconnect'] = () => {
      github({ ...CONNECTED, connected: false, account: null })
      return { ok: true }
    }
    render('/preferencias')
    const card = await region('GitHub')
    expect(await within(card).findByText('✓ Conectado como ana')).toBeInTheDocument()
    expect(await within(card).findByRole('link', { name: 'Site novo ana/site-novo' })).toHaveAttribute(
      'href',
      '/projetos/p1?ver=codigo',
    )
    await userEvent.click(within(card).getByRole('button', { name: 'Desconectar' }))
    expect(await within(card).findByRole('button', { name: 'Conectar o GitHub' })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Apagar o app no GitHub/ })).toHaveAttribute(
      'href',
      CONNECTED.app_url,
    )
  })
})

describe('entradas para a aba', () => {
  it('em Editar projeto, dá para ligar um repositório e desligar', async () => {
    const linked = addTask(h.db, { project_id: 'p1', title: 'Frete', pull_number: 32 })
    addRepo(h.db)
    h.db.rpc.github_unlink = ({ p_project }) => {
      h.db.tables.project_repos = (h.db.tables.project_repos ?? []).filter((r) => r.project_id !== p_project)
      Object.assign(task(linked.id) ?? {}, { pull_number: null })
      return null
    }
    const { router } = await open('')
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const sheet = await screen.findByRole('dialog')
    expect(await within(sheet).findByText('ana/site-novo')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Desligar' }))
    expect(await screen.findByText('Repositório desligado')).toBeInTheDocument()
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Ligar um repositório' }))
    await waitFor(() => expect(router.state.location.search).toBe('?ver=codigo'))
    expect(await screen.findByRole('heading', { name: 'Veja daqui o que está no ar' })).toBeInTheDocument()
  })
})
