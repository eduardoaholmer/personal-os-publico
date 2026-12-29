// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { type GitHubClient, GitHubError, type Installation, type RepoChoice } from '../github/client.ts'
import { at, commit, deployment, repo } from '../github/fixtures.ts'
import { createReader } from '../github/reader.ts'
import { type Snapshot } from '../github/snapshot.ts'
import { type AppRow, type GitHubStore, type Target } from '../github/store.ts'
import { hmac, signState, verifyState } from '../state.ts'
import { createGitHubHandler } from './github.ts'

const NOW = Date.parse(at('15:00'))
const APP = 'https://app.exemplo.test'
const FN = 'https://ref.exemplo.test/functions/v1'
const config = { supabaseUrl: 'http://kong', serviceKey: 'x', appUrls: [APP], functionsUrl: FN }
const HOOK = 'aaaaaaaa-9999-4000-8000-000000000001'
const PROJECT = 'aaaaaaaa-2222-4000-8000-000000000001'
const saved: AppRow = {
  userId: 'u1',
  id: HOOK,
  appId: 7,
  slug: 'personal-os-ana',
  installation: 55,
  key: 'chave',
  hookSecret: 'segredo-aviso',
}
const choice: RepoChoice = { id: 9, nodeId: 'R_9', name: 'ana/loja', private: true, pushedAt: null }
const target = (patch: Partial<Target> = {}): Target => ({
  id: 'p1',
  userId: 'u1',
  nodeId: 'R_9',
  environment: 'Production',
  history: null,
  claim: 'c1',
  ...patch,
})

function setup(app: AppRow | null = saved, targets: Target[] = [target()]) {
  const state = { app }
  const node = repo(
    [commit('b', '14:00', ['a']), commit('a', '10:00', [])],
    [deployment(1, 'b', '14:01', [['SUCCESS', '14:05']])],
  )
  const github = {
    register: vi.fn(async () => ({
      appId: 7,
      slug: 'personal-os-ana',
      htmlUrl: 'https://github.com/x',
      key: 'chave',
      hookSecret: 'segredo-aviso',
    })),
    installation: vi.fn(async (): Promise<Installation | null> => ({ id: 55, account: 'ana' })),
    uninstall: vi.fn(async () => {}),
    repositories: vi.fn(async () => [choice]),
    repository: vi.fn(async () => choice),
    read: vi.fn(async () => node),
    commitTimes: vi.fn(async () => ({ times: [] as string[], whole: true })),
  }
  const store = {
    userFromJwt: vi.fn(async (jwt: string) => (jwt === 'jwt-bom' ? 'u1' : null)),
    secrets: vi.fn(async () => ({ stateSecret: 'segredo-state', syncSecret: 'segredo-sync' })),
    saveApp: vi.fn(async () => {}),
    forgetApp: vi.fn(async () => {
      state.app = null
    }),
    app: vi.fn(async (by: { userId: string } | { id: string }) =>
      state.app && ('id' in by ? by.id === state.app.id : by.userId === state.app.userId) ? state.app : null,
    ),
    setInstallation: vi.fn(async () => {}),
    link: vi.fn(async () => true),
    claim: vi.fn(async () => targets),
    save: vi.fn<(one: Target, shot: Snapshot) => Promise<string | null>>(async () => null),
    release: vi.fn(async () => {}),
  }
  const later: Promise<unknown>[] = []
  const sleep = vi.fn(async () => {})
  const now = () => NOW
  const reader = createReader({
    github: github as unknown as GitHubClient,
    store: store as unknown as GitHubStore,
    now,
    sleep,
  })
  const handler = createGitHubHandler({
    config,
    github: github as unknown as GitHubClient,
    store: store as unknown as GitHubStore,
    reader,
    now,
    uuid: () => HOOK,
    defer: (work) => void later.push(work),
  })
  const post = (route: string, body: unknown = {}, jwt: string | null = 'jwt-bom') =>
    handler(
      new Request(`${FN}/github/${route}`, {
        method: 'POST',
        headers: { origin: APP, ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
        body: JSON.stringify(body),
      }),
    )
  const visit = (path: string) => handler(new Request(`${FN}/github/${path}`))
  const hook = async (event: string, body: unknown, { secret = 'segredo-aviso', id = HOOK } = {}) => {
    const text = JSON.stringify(body)
    const signature = [...(await hmac(secret, text))].map((b) => b.toString(16).padStart(2, '0')).join('')
    return handler(
      new Request(`${FN}/github/webhook/${id}`, {
        method: 'POST',
        headers: { 'x-github-event': event, 'x-hub-signature-256': `sha256=${signature}` },
        body: text,
      }),
    )
  }
  return { github, store, sleep, handler, post, visit, hook, settle: () => Promise.all(later) }
}

const stateFor = (r = `${APP}/projetos/1?ver=codigo`, n = HOOK, e = NOW + 1000) =>
  signState({ u: 'u1', n, e, r }, 'segredo-state')
const locationOf = (res: Response) => new URL(res.headers.get('location') ?? '')

describe('conectar', () => {
  it('na primeira vez, manda registrar um app só de leitura', async () => {
    const { post } = setup(null)
    const res = await post('start', { returnTo: `${APP}/projetos/1` })
    const { url, manifest } = (await res.json()) as { url: string; manifest: string }
    expect(url).toMatch(/^https:\/\/github\.com\/settings\/apps\/new\?state=/)
    const check = await verifyState(new URL(url).searchParams.get('state') ?? '', 'segredo-state', NOW, [APP])
    expect(check).toMatchObject({ ok: true, payload: { u: 'u1', n: HOOK, r: `${APP}/projetos/1` } })
    const sent = JSON.parse(manifest) as {
      public: boolean
      default_permissions: Record<string, string>
      hook_attributes: unknown
      setup_url: string
    }
    expect(new Set(Object.values(sent.default_permissions))).toEqual(new Set(['read']))
    expect(sent.public).toBe(false)
    expect(sent.hook_attributes).toEqual({ url: `${FN}/github/webhook/${HOOK}`, active: true })
    expect(sent.setup_url).toBe(`${FN}/github/installed/${HOOK}`)
  })

  it('já registrado, vai direto escolher os repositórios', async () => {
    const { post } = setup()
    const body = (await (await post('start', { returnTo: APP })).json()) as Record<string, string>
    expect(body.url).toMatch(/^https:\/\/github\.com\/apps\/personal-os-ana\/installations\/new\?state=/)
    expect(body.manifest).toBeUndefined()
  })

  it('app apagado no GitHub: esquece as chaves e começa do zero', async () => {
    const { post, github, store } = setup()
    github.installation.mockRejectedValue(new GitHubError(401, 'x'))
    const body = (await (await post('start', { returnTo: APP })).json()) as Record<string, string>
    expect(store.forgetApp).toHaveBeenCalledWith('u1')
    expect(body.manifest).toBeDefined()
  })

  it('recusa sem sessão ou com volta para fora do app', async () => {
    const { post } = setup()
    expect((await post('start', { returnTo: APP }, null)).status).toBe(401)
    expect((await post('start', { returnTo: 'https://outro.test' })).status).toBe(400)
  })

  it('registrado: guarda as chaves e segue para a escolha', async () => {
    const { visit, store } = setup(null)
    const res = await visit(`registered?code=abc&state=${await stateFor()}`)
    expect(store.saveApp).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        id: HOOK,
        appId: 7,
        key: 'chave',
        hookSecret: 'segredo-aviso',
      }),
    )
    expect(locationOf(res).pathname).toBe('/apps/personal-os-ana/installations/new')
  })

  it('volta com o motivo quando algo dá errado no registro', async () => {
    const { visit, github, store } = setup(null)
    const old = await visit(`registered?code=abc&state=${await stateFor(APP, HOOK, NOW - 1)}`)
    expect(locationOf(old).search).toBe('?github=erro&motivo=estado')
    github.register.mockRejectedValue(new GitHubError(404, 'x'))
    const res = await visit(`registered?code=abc&state=${await stateFor()}`)
    expect(locationOf(res).search).toBe('?ver=codigo&github=erro&motivo=falha')
    expect(store.saveApp).not.toHaveBeenCalled()
  })

  it('instalado: confere no GitHub, e não no endereço, e volta para onde estava', async () => {
    const { visit, store, settle } = setup()
    const res = await visit(`installed/${HOOK}?installation_id=999&state=${await stateFor()}`)
    expect(store.setInstallation).toHaveBeenCalledWith('u1', { id: 55, account: 'ana' })
    expect(locationOf(res).href).toBe(`${APP}/projetos/1?ver=codigo&github=conectado`)
    await settle()
    expect(store.save).toHaveBeenCalled()
  })

  it('mudou a escolha direto no GitHub: volta para Preferências', async () => {
    const { visit } = setup()
    expect(locationOf(await visit(`installed/${HOOK}?setup_action=update`)).href).toBe(
      `${APP}/preferencias?github=conectado`,
    )
    expect(locationOf(await visit('installed/nada')).search).toBe('?github=erro&motivo=estado')
  })

  it('desistiu de instalar: volta dizendo', async () => {
    const { visit, github } = setup()
    github.installation.mockResolvedValue(null)
    expect(locationOf(await visit(`installed/${HOOK}`)).search).toBe('?github=erro&motivo=negado')
  })
})

describe('repositórios', () => {
  it('lista sem expor o que o app não precisa', async () => {
    const { post } = setup()
    expect(await (await post('repos')).json()).toEqual({
      repos: [{ id: 9, name: 'ana/loja', private: true, moved_at: null }],
    })
  })

  it('sem instalação, diz que falta conectar', async () => {
    const { post } = setup({ ...saved, installation: null })
    expect((await post('repos')).status).toBe(409)
    expect((await post('link', { projectId: PROJECT, repoId: 9 })).status).toBe(409)
  })

  it('liga o que o GitHub confirma e já lê', async () => {
    const { post, store } = setup()
    expect((await post('link', { projectId: PROJECT, repoId: 9 })).status).toBe(200)
    expect(store.link).toHaveBeenCalledWith('u1', PROJECT, choice)
    expect(store.claim).toHaveBeenCalledWith({ userId: 'u1', projectId: PROJECT })
    expect(store.save).toHaveBeenCalledOnce()
  })

  it('não liga o que o app não alcança, nem em projeto dos outros', async () => {
    const { post, github, store } = setup()
    store.link.mockResolvedValueOnce(false)
    expect((await post('link', { projectId: PROJECT, repoId: 9 })).status).toBe(404)
    github.repository.mockRejectedValue(new GitHubError(404, 'x'))
    expect((await post('link', { projectId: PROJECT, repoId: 10 })).status).toBe(409)
    expect((await post('link', { projectId: 'x', repoId: 10 })).status).toBe(400)
    expect(store.save).not.toHaveBeenCalled()
  })

  it('desconectar tira o app do GitHub; se o GitHub não responder, avisa', async () => {
    const { post, github, store } = setup()
    expect((await post('disconnect')).status).toBe(200)
    expect(github.uninstall).toHaveBeenCalledWith(saved, 55)
    expect(store.setInstallation).toHaveBeenCalledWith('u1', null)
    store.setInstallation.mockClear()
    github.uninstall.mockRejectedValueOnce(new GitHubError(404, 'x'))
    expect((await post('disconnect')).status).toBe(200)
    github.uninstall.mockRejectedValueOnce(new GitHubError(502, 'x'))
    store.setInstallation.mockClear()
    expect((await post('disconnect')).status).toBe(502)
    expect(store.setInstallation).not.toHaveBeenCalled()
  })
})

describe('avisos do GitHub', () => {
  const push = (ref: string) => ({ ref, repository: { id: 9, default_branch: 'main' } })

  it('lê o repositório depois de responder', async () => {
    const { hook, store, settle } = setup()
    expect((await hook('push', push('refs/heads/main'))).status).toBe(202)
    await settle()
    expect(store.claim).toHaveBeenCalledWith({ userId: 'u1', repoId: 9 })
    const [, shot] = store.save.mock.calls[0] ?? []
    expect(shot).toMatchObject({
      full_name: 'ana/loja',
      environment: 'Production',
      releases: [{ state: 'live' }],
    })
    expect(shot?.history.commits).toHaveLength(2)
  })

  it('recusa assinatura errada, app desconhecido e app sem segredo', async () => {
    const { hook, store } = setup()
    expect((await hook('push', push('refs/heads/main'), { secret: 'outro' })).status).toBe(401)
    expect(
      (await hook('push', push('refs/heads/main'), { id: 'aaaaaaaa-9999-4000-8000-000000000002' })).status,
    ).toBe(401)
    const bare = setup({ ...saved, hookSecret: '' })
    // Um HMAC não pode nascer de uma chave vazia: aqui basta que nada passe sem segredo guardado.
    const res = await bare.handler(
      new Request(`${FN}/github/webhook/${HOOK}`, { method: 'POST', body: '{}' }),
    )
    expect(res.status).toBe(401)
    expect(store.claim).not.toHaveBeenCalled()
  })

  it('ignora commit em outro ramo e aviso sem repositório', async () => {
    const { hook, store } = setup()
    expect((await hook('push', push('refs/heads/ideia'))).status).toBe(200)
    expect((await hook('ping', { zen: 'x' })).status).toBe(200)
    expect(store.claim).not.toHaveBeenCalled()
  })

  it('app tirado da conta: confere a conexão', async () => {
    const { hook, github, store, settle } = setup()
    github.installation.mockResolvedValue(null)
    await hook('installation', { action: 'deleted' })
    await settle()
    expect(store.setInstallation).toHaveBeenCalledWith('u1', null)
  })
})

describe('a leitura', () => {
  it('lê de novo o que mudou no meio, com uma pausa, e não para sempre', async () => {
    const { post, store, sleep } = setup()
    store.save.mockResolvedValueOnce('c2').mockResolvedValueOnce(null)
    await post('refresh', { projectId: PROJECT })
    expect(store.claim).toHaveBeenCalledWith({ userId: 'u1', projectId: PROJECT, minAge: 60 })
    expect(store.save.mock.calls.map(([one]) => one.claim)).toEqual(['c1', 'c2'])
    expect(sleep).toHaveBeenCalledTimes(1)
    store.save.mockClear()
    store.save.mockResolvedValue('sempre')
    await post('refresh', { projectId: PROJECT })
    expect(store.save).toHaveBeenCalledTimes(4)
    expect(store.release).toHaveBeenLastCalledWith(expect.objectContaining({ claim: 'sempre' }), false)
  })

  it('acesso perdido fica marcado; GitHub fora do ar, não', async () => {
    const { post, github, store } = setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    github.read.mockRejectedValueOnce(new GitHubError(404, 'x'))
    expect(await (await post('refresh')).json()).toEqual({ read: 0 })
    expect(store.release).toHaveBeenLastCalledWith(expect.anything(), true)
    github.read.mockRejectedValueOnce(new GitHubError(502, 'x'))
    await post('refresh')
    expect(store.release).toHaveBeenLastCalledWith(expect.anything(), false)
  })

  it('descobre onde ele publica quando o nome é outro', async () => {
    const { post, github } = setup(saved, [target({ environment: null })])
    const other = repo([], [])
    github.read.mockResolvedValueOnce({
      ...other,
      recent: { nodes: [{ environment: 'Preview' }, { environment: 'Production – loja' }] },
    })
    await post('refresh')
    expect(github.read.mock.calls.map((call) => (call as unknown[])[3])).toEqual([
      expect.arrayContaining(['Production', 'github-pages']),
      ['Production – loja'],
    ])
  })

  it('com mais de cem commits, busca as datas que faltam só quando há um buraco', async () => {
    const many = Array.from({ length: 100 }, (_, i) => commit(`c${i}`, '14:00', []))
    const sec = (time: string, day?: number) => Date.parse(at(time, day)) / 1000
    const read = async (history: Target['history']) => {
      const all = setup(saved, [target({ history })])
      all.github.read.mockResolvedValue(repo(many, []))
      all.github.commitTimes.mockResolvedValue({ times: [at('14:00'), at('09:00', 20)], whole: true })
      await all.post('refresh')
      return { ...all, shot: all.store.save.mock.calls[0]?.[1] }
    }
    const first = await read(null)
    expect(first.github.commitTimes).toHaveBeenCalledOnce()
    expect(first.shot?.history.commits).toEqual([sec('09:00', 20), sec('14:00')])
    const near = await read({ since: sec('00:00', 1), commits: [sec('14:00')], releases: [] })
    expect(near.github.commitTimes).not.toHaveBeenCalled()
    expect(near.shot?.history.commits).toHaveLength(100)
    const gap = await read({ since: sec('00:00', 1), commits: [sec('10:00', 10)], releases: [] })
    expect(gap.github.commitTimes).toHaveBeenCalledWith(saved, 55, 'R_9', '2026-12-10T10:00:00.000Z')
    expect(gap.shot?.history.since).toBe(sec('00:00', 1))
  })

  it('a volta de hora em hora só atende o banco', async () => {
    const { handler, store } = setup()
    const call = (secret: string) =>
      handler(new Request(`${FN}/github/round`, { method: 'POST', headers: { 'x-sync-secret': secret } }))
    expect((await call('errado')).status).toBe(401)
    expect(await (await call('segredo-sync')).json()).toEqual({ read: 1 })
    expect(store.claim).toHaveBeenCalledWith({ minAge: 3000 })
  })
})

describe('rotas', () => {
  it('responde ao navegador só pelo endereço do app e recusa o resto', async () => {
    const { handler, visit, post } = setup()
    const res = await handler(
      new Request(`${FN}/github/start`, { method: 'OPTIONS', headers: { origin: APP } }),
    )
    expect(res.headers.get('access-control-allow-origin')).toBe(APP)
    expect((await visit('start')).status).toBe(404)
    expect((await post('qualquer')).status).toBe(404)
  })
})
