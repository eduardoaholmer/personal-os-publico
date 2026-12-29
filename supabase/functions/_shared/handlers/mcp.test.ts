// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { fakeFetch } from '../fake-fetch.ts'
import { createMcpHandler } from './mcp.ts'

const config = {
  supabaseUrl: 'http://kong:8000',
  publicKey: 'chave-publica',
  functionsUrl: 'https://abc.supabase.co/functions/v1',
  appUrls: ['http://localhost:5190', 'https://os.exemplo.test'],
}
const URL_MCP = `${config.functionsUrl}/mcp`
const NOW = Date.parse('2026-12-26T15:00:00Z')

const token = (claims: object) =>
  `x.${btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.y`
const CLAUDE = token({ sub: 'u1', client_id: 'c1', nome: 'ação ÿ~' })
const APP = token({ sub: 'u1' })

type Handlers = Parameters<typeof fakeFetch>[0]
const user = { method: 'GET', url: 'http://kong:8000/auth/v1/user', reply: { body: { id: 'u1' } } }
const profile = {
  method: 'GET',
  url: 'http://kong:8000/rest/v1/profiles',
  reply: { body: [{ timezone: 'America/Sao_Paulo', week_start: 1, preferences: {} }] },
}
const spaces = {
  method: 'GET',
  url: 'http://kong:8000/rest/v1/workspaces',
  reply: { body: [{ id: 'w1', name: 'Pessoal' }] },
}

function server(handlers: Handlers = [user, profile, spaces]) {
  const { fetch, requests } = fakeFetch(handlers)
  const handle = createMcpHandler({ config, fetch, now: () => NOW })
  const send = (body: unknown, { jwt = CLAUDE, headers = {}, method = 'POST' }: Sent = {}) =>
    handle(
      new Request(URL_MCP, {
        method,
        headers: { ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), ...headers },
        ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
      }),
    )
  return { handle, send, requests }
}
type Sent = { jwt?: string | null; headers?: Record<string, string>; method?: string }
const ask = (method: string, params?: unknown, id: unknown = 1) => ({ jsonrpc: '2.0', id, method, params })

describe('conector do Claude: entrada', () => {
  it('diz onde se autoriza, com o próprio endereço exato', async () => {
    const { handle } = server()
    const res = await handle(new Request(`${URL_MCP}/oauth-protected-resource`))
    expect(await res.json()).toMatchObject({
      resource: URL_MCP,
      authorization_servers: ['https://abc.supabase.co/auth/v1'],
    })
  })

  it('sem token, responde 401 e aponta para onde se autoriza', async () => {
    const { send, requests } = server()
    const res = await send(ask('ping'), { jwt: null })
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toBe(
      `Bearer resource_metadata="${URL_MCP}/oauth-protected-resource"`,
    )
    expect(requests).toHaveLength(0)
  })

  it('o token do app não serve aqui', async () => {
    const { send, requests } = server()
    expect((await send(ask('ping'), { jwt: APP })).status).toBe(401)
    expect((await send(ask('ping'), { jwt: 'nada' })).status).toBe(401)
    expect(requests).toHaveLength(0)
  })

  it('pergunta ao Supabase a cada pedido: desconectado, para na hora', async () => {
    const { send } = server([{ ...user, reply: { status: 403 } }])
    const res = await send(ask('ping'))
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toContain('error="invalid_token"')
  })

  it('Supabase fora do ar não derruba a conexão', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { send } = server([{ ...user, reply: { status: 502 } }])
    expect((await send(ask('ping'))).status).toBe(503)
    log.mockRestore()
  })

  it('sessão que vence no meio pede para autorizar de novo', async () => {
    const { send } = server([user, { ...profile, reply: { status: 401, body: {} } }, spaces])
    expect((await send(ask('tools/call', { name: 'listar_ideias' }))).status).toBe(401)
  })

  it('uma página qualquer aberta no navegador não fala com ele', async () => {
    const { send } = server()
    expect((await send(ask('ping'), { headers: { Origin: 'https://golpe.test' } })).status).toBe(403)
    expect((await send(ask('ping'), { headers: { Origin: 'https://claude.ai' } })).status).toBe(200)
  })

  it('não guarda conversa: só POST, e nenhuma outra rota', async () => {
    const { handle, send } = server()
    expect((await send(null, { method: 'GET' })).status).toBe(405)
    expect((await send(null, { method: 'DELETE' })).status).toBe(405)
    expect((await handle(new Request(`${URL_MCP}/outra`))).status).toBe(404)
  })
})

describe('conector do Claude: protocolo', () => {
  it('combina a versão e se apresenta', async () => {
    const { send } = server()
    const start = async (protocolVersion: string) =>
      (
        (await (await send(ask('initialize', { protocolVersion }))).json()) as {
          result: Record<string, unknown>
        }
      ).result
    expect((await start('2025-06-18')).protocolVersion).toBe('2025-06-18')
    const latest = await start('1999-01-01')
    expect(latest.protocolVersion).toBe('2025-11-25')
    expect(latest.instructions).toContain('Finanças ficam fora')
  })

  it('aviso não tem resposta; vários pedidos juntos têm uma cada', async () => {
    const { send } = server()
    const note = { jsonrpc: '2.0', method: 'notifications/initialized' }
    expect((await send(note)).status).toBe(202)
    const res = await send([ask('ping', {}, 'a'), note, ask('nada', {}, 'b')])
    expect(await res.json()).toEqual([
      { jsonrpc: '2.0', id: 'a', result: {} },
      { jsonrpc: '2.0', id: 'b', error: { code: -32601, message: 'Método que não existe' } },
    ])
  })

  it('recusa o que não é um pedido', async () => {
    const { send } = server()
    expect((await send('{')).status).toBe(400)
    expect((await send([])).status).toBe(400)
    expect((await send(ask('ping'), { headers: { 'MCP-Protocol-Version': '1999-01-01' } })).status).toBe(400)
    for (const wrong of ['texto', { id: 1, method: 'ping' }, ask('ping', {}, { a: 1 })])
      expect(await (await send(JSON.stringify(wrong))).json()).toMatchObject({ error: { code: -32600 } })
  })

  it('toda ferramenta tem título e diz se muda algo; nenhuma apaga nem fala de dinheiro', async () => {
    const { send } = server()
    const { result } = (await (await send(ask('tools/list'))).json()) as {
      result: { tools: Array<{ name: string; title: string; description: string; annotations: object }> }
    }
    expect(result.tools.length).toBeGreaterThan(20)
    for (const one of result.tools) {
      expect(one.name).toMatch(/^[a-z_]{3,64}$/)
      expect(one.name).not.toMatch(/apagar|excluir|remover|financ|gasto|conta/)
      expect(one.title).not.toBe('')
      expect(one.annotations).toHaveProperty('readOnlyHint')
    }
    const unread = result.tools.filter((one) => !(one.annotations as { readOnlyHint: boolean }).readOnlyHint)
    expect(unread.map((one) => one.name).sort()).toEqual([
      'acrescentar_na_nota',
      'adicionar_compras',
      'criar_evento',
      'criar_ideia',
      'criar_nota',
      'criar_tarefa',
      'marcar_habito',
      'mudar_evento',
      'mudar_ideia',
      'mudar_link',
      'mudar_tarefa',
      'salvar_link',
    ])
  })

  it('consulta com o token da pessoa e a chave pública, nunca em tabelas de finanças', async () => {
    const { send, requests } = server([
      user,
      profile,
      spaces,
      { method: 'GET', url: 'http://kong:8000/rest/v1/', reply: { body: [] } },
    ])
    const { result } = (await (await send(ask('tools/list'))).json()) as {
      result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> }
    }
    const needs: Record<string, object> = { buscar: { texto: 'casa' } }
    const broken: string[] = []
    for (const { name } of result.tools.filter((one) => one.annotations.readOnlyHint)) {
      const text = await (await send(ask('tools/call', { name, arguments: needs[name] ?? {} }))).text()
      if (text.includes('não respondeu agora')) broken.push(name)
    }
    expect(broken).toEqual([])
    expect(requests.length).toBeGreaterThan(30)
    for (const { headers, url } of requests) {
      expect(headers.apikey).toBe('chave-publica')
      expect(headers.authorization).toBe(`Bearer ${CLAUDE}`)
      expect(url).not.toMatch(/finance|project_files|push_|activity|storage/)
    }
  })

  it('campo errado volta como recusa explicada, sem ir ao banco', async () => {
    const { send, requests } = server()
    const call = async (args: unknown) =>
      (
        (await (await send(ask('tools/call', { name: 'criar_tarefa', arguments: args }))).json()) as {
          result: { isError: boolean; content: [{ text: string }] }
        }
      ).result
    const wrong = await call({ titulo: 'x', dia: '2027-02-30' })
    expect(wrong.isError).toBe(true)
    expect(wrong.content[0].text).toBe('O campo "dia" precisa ser um dia que existe, como 2027-01-31.')
    expect((await call({ titulo: ' ' })).content[0].text).toBe('O campo "titulo" não pode ficar vazio.')
    expect((await call({ titulo: 'x', constructor: 1 })).content[0].text).toContain('Campo que não existe')
    expect((await call({ titulo: 'x', hora: '10:00' })).content[0].text).toContain('precisam do dia')
    expect(requests.some((one) => one.method === 'POST')).toBe(false)
  })

  it('erro do banco não vaza detalhe', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { send } = server([
      user,
      profile,
      spaces,
      {
        method: 'GET',
        url: 'http://kong:8000/rest/v1/ideas',
        reply: { status: 500, body: { code: 'XX000', message: 'segredo interno' } },
      },
    ])
    const text = await (await send(ask('tools/call', { name: 'listar_ideias' }))).text()
    expect(text).toContain('Tente de novo daqui a pouco')
    expect(text).not.toContain('segredo')
    expect(log.mock.calls.flat().join(' ')).not.toContain('segredo')
    log.mockRestore()
  })
})

describe('conector do Claude: ver_dia', () => {
  const rest = 'http://kong:8000/rest/v1'
  const event = {
    ...{ id: 'e1', workspace_id: 'w1', title: 'Terapia', location: '', notes: '', url: null },
    ...{ starts_at: '2026-12-26T18:00:00Z', ends_at: '2026-12-26T19:00:00Z', starts_on: null, ends_on: null },
    ...{ all_day: false, recurrence: null, exdates: [], remind_before: null, remind_before_2: null },
  }
  const day = async (args: object, events: object[] = []) => {
    const { send } = server([
      user,
      profile,
      spaces,
      { method: 'GET', url: `${rest}/events`, reply: { body: events } },
      { method: 'GET', url: `${rest}/`, reply: { body: [] } },
    ])
    const { result } = (await (
      await send(ask('tools/call', { name: 'ver_dia', arguments: args }))
    ).json()) as {
      result: { isError?: boolean; content: [{ text: string }] }
    }
    expect(result.isError, result.content[0].text).not.toBe(true)
    return JSON.parse(result.content[0].text) as Record<string, unknown>
  }

  it('dia vazio diz que está vazio, e o que foi olhado', async () => {
    expect(await day({})).toEqual({
      dia: '2026-12-26',
      semana: 'Sábado',
      agora: '12:00',
      nada: 'Nada marcado para este dia: sem eventos, tarefas para o dia, hábitos, refeições planejadas, tarefas atrasadas, tarefas em andamento, marcos até 7 dias depois e decisões até 7 dias depois.',
      aviso: 'Compromissos que estão só no Google Agenda não aparecem aqui.',
    })
  })

  it('dia com algo marcado diz só o que falta', async () => {
    const { eventos, nada } = await day({}, [event])
    expect(eventos).toMatchObject([{ titulo: 'Terapia' }])
    expect(nada).toMatch(/^Sem tarefas para o dia, hábitos/)
    expect(nada).not.toContain('eventos')
  })

  it('em outro dia, não diz nada sobre atraso, que só é olhado hoje', async () => {
    const { nada } = await day({ dia: '2026-12-30' })
    expect(nada).toMatch(/^Nada marcado para este dia/)
    expect(nada).not.toMatch(/atrasadas|andamento/)
  })
})

describe('conector do Claude: ver_projeto', () => {
  const rest = 'http://kong:8000/rest/v1'
  const project = {
    ...{
      id: 'p1',
      workspace_id: 'w1',
      name: 'Loja',
      description: '',
      status: 'active',
      stack: [],
      links: [],
    },
    archived_at: null,
  }
  const commit = (title: string, at: string) => ({ sha: title, title, at, add: 1, del: 0 })
  const repo = {
    ...{ full_name: 'ana/loja', environment: 'Production', site_url: 'https://loja.test', lost_at: null },
    read_at: '2026-12-26T14:58:00Z',
    releases: [
      { state: 'live', at: '2026-12-25T21:20:00Z', commits: [commit('Abre a loja', '2026-12-25T21:00:00Z')] },
      { state: 'failed', at: '2026-12-26T14:20:00Z', commits: [commit('Frete', '2026-12-26T14:10:00Z')] },
    ],
    ahead: [commit('Fonte', '2026-12-26T14:50:00Z')],
    pulls: [
      {
        ...{ number: 32, title: 'Frete pelo CEP', draft: false, conflict: true },
        checks: [
          { name: 'Tipos', state: 'ok' },
          { name: 'Testes', state: 'fail' },
        ],
      },
    ],
  }
  const code = async (repos: object[]) => {
    const { send } = server([
      user,
      profile,
      spaces,
      { method: 'GET', url: `${rest}/projects`, reply: { body: [project] } },
      { method: 'GET', url: `${rest}/project_repos`, reply: { body: repos } },
      { method: 'GET', url: `${rest}/`, reply: { body: [] } },
    ])
    const { result } = (await (
      await send(ask('tools/call', { name: 'ver_projeto', arguments: { projeto: 'Loja' } }))
    ).json()) as { result: { isError?: boolean; content: [{ text: string }] } }
    expect(result.isError, result.content[0].text).not.toBe(true)
    return (JSON.parse(result.content[0].text) as { codigo?: unknown }).codigo
  }

  it('diz o que está no ar, o que falhou e os PRs, na hora da pessoa', async () => {
    expect(await code([repo])).toEqual({
      repositorio: 'ana/loja',
      lido_em: '2026-12-26 11:58',
      site: 'https://loja.test',
      no_ar_desde: '2026-12-25 18:20',
      ultima_publicacao: 'falhou',
      prs_abertos: [
        {
          numero: 32,
          titulo: 'Frete pelo CEP',
          em_conflito: true,
          testes: '1 de 2 passaram',
          falhou_em: ['Testes'],
        },
      ],
      ultimos_commits: [
        { titulo: 'Fonte', em: '2026-12-26 11:50' },
        { titulo: 'Frete', em: '2026-12-26 11:10' },
        { titulo: 'Abre a loja', em: '2026-12-25 18:00' },
      ],
    })
  })

  it('sem repositório, não fala de código', async () => {
    expect(await code([])).toBeUndefined()
  })
})

describe('conector do Claude: quando dois mexem juntos', () => {
  const rest = 'http://kong:8000/rest/v1'
  const task = {
    ...{
      id: 't1',
      workspace_id: 'w1',
      project_id: null,
      milestone_id: null,
      course_id: null,
      parent_id: null,
    },
    ...{ title: 'Regar', notes: '', status: 'todo', priority: 'medium', due_at: '2026-12-25T00:00:00Z' },
    ...{ has_time: false, recurrence: 'FREQ=DAILY', remind_before: null, remind_before_2: null },
    ...{ position: 1, completed_at: null },
  }
  const ID = '11111111-1111-4111-8111-111111111111'
  const finish = ask('tools/call', { name: 'mudar_tarefa', arguments: { id: ID, situacao: 'feita' } })
  const read = { method: 'GET', url: `${rest}/tasks`, reply: { body: [task] } }

  it('concluída por outro aparelho no meio: não cria a próxima em dobro', async () => {
    const { send, requests } = server([
      user,
      profile,
      spaces,
      read,
      { method: 'PATCH', url: rest, reply: { body: [] } },
    ])
    expect(await (await send(finish)).text()).toContain('mudou no app agora há pouco')
    expect(requests.find((one) => one.method === 'PATCH')?.url).toContain('status=neq.done')
    expect(requests.some((one) => one.method === 'POST')).toBe(false)
  })

  it('se a próxima não puder ser criada, a tarefa volta a ficar aberta', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { send, requests } = server([
      user,
      profile,
      spaces,
      read,
      {
        method: 'PATCH',
        url: rest,
        reply: (req) => ({ body: [{ ...task, ...(JSON.parse(req.body) as object) }] }),
      },
      { method: 'POST', url: rest, reply: { status: 500, body: {} } },
    ])
    expect(await (await send(finish)).text()).toContain('isError')
    const patches = requests
      .filter((one) => one.method === 'PATCH')
      .map((one) => JSON.parse(one.body) as object)
    expect(patches.at(-1)).toEqual({ status: 'todo', completed_at: null })
    log.mockRestore()
  })

  it('nota mudada no meio: lê de novo e não perde o que a pessoa escreveu', async () => {
    const versions = ['Antes', 'Antes e mais']
    let reads = 0
    const note = () => {
      const content = versions[Math.min(reads, 1)] as string
      return {
        id: ID,
        workspace_id: 'w1',
        folder_id: null,
        title: 'N',
        content,
        tags: [],
        updated_at: `2026-12-26T1${reads++}:00:00Z`,
      }
    }
    const { send, requests } = server([
      user,
      profile,
      spaces,
      { method: 'GET', url: `${rest}/notes`, reply: () => ({ body: [note()] }) },
      {
        method: 'PATCH',
        url: `${rest}/notes`,
        reply: (req) => ({
          body: req.url.includes('T10') ? [] : [{ ...note(), ...(JSON.parse(req.body) as object) }],
        }),
      },
    ])
    await send(ask('tools/call', { name: 'acrescentar_na_nota', arguments: { id: ID, texto: 'Fim' } }))
    const patches = requests.filter((one) => one.method === 'PATCH')
    expect(patches).toHaveLength(2)
    expect(JSON.parse(patches[1]?.body ?? '{}')).toEqual({ content: 'Antes e mais\n\nFim' })
  })
})

describe('conector do Claude: ideias e links', () => {
  const rest = 'http://kong:8000/rest/v1'
  const ID = '00000000-0000-4000-8000-000000000001'
  const call = async (table: string, row: object, name: string, args: object) => {
    const { send, requests } = server([
      user,
      profile,
      spaces,
      { method: 'GET', url: `${rest}/${table}`, reply: { body: [row] } },
      {
        method: 'PATCH',
        url: `${rest}/${table}`,
        reply: (req) => ({ body: [{ ...row, ...(JSON.parse(req.body) as object) }] }),
      },
    ])
    const res = await send(ask('tools/call', { name, arguments: { id: ID, ...args } }))
    const { result } = (await res.json()) as {
      result: { isError?: boolean; content: [{ text: string }] }
    }
    const patch = requests.find((one) => one.method === 'PATCH')?.body
    return {
      text: result.content[0].text,
      refused: Boolean(result.isError),
      patch: patch ? (JSON.parse(patch) as Record<string, unknown>) : undefined,
    }
  }
  const idea = {
    ...{ id: ID, workspace_id: 'w1', title: 'Clube de leitura', notes: 'Antes', stage: 'captured' },
    ...{ for_whom: 'A turma', to_find_out: '', first_step: '' },
    ...{ became_at: null, created_at: '2026-12-01T12:00:00Z' },
  }
  const link = {
    ...{ id: ID, workspace_id: 'w1', kind: 'read', url: 'https://youtu.be/abc', title: 'Aula', notes: '' },
    ...{ medium: null, takeaway: '', read_at: null, created_at: '2026-12-01T12:00:00Z' },
  }

  it('responder às perguntas sobe a etapa, sem gravar a etapa', async () => {
    const { patch, text } = await call('ideas', idea, 'mudar_ideia', {
      falta_descobrir: 'Quem topa',
      primeiro_passo: 'Chamar três pessoas',
      acrescentar_observacoes: 'Depois',
    })
    expect(patch).toEqual({
      to_find_out: 'Quem topa',
      first_step: 'Chamar três pessoas',
      notes: 'Antes\n\nDepois',
      looked_at: '2026-12-26T15:00:00.000Z',
    })
    expect(JSON.parse(text)).toMatchObject({ ideia: { etapa: 'planejada', para_quem: 'A turma' } })
  })

  it('a ideia que já saiu do papel não muda por aqui', async () => {
    const gone = { ...idea, became_at: '2026-12-10T12:00:00Z' }
    const { refused, text, patch } = await call('ideas', gone, 'mudar_ideia', { para_quem: 'Todos' })
    expect([refused, patch]).toEqual([true, undefined])
    expect(text).toContain('já virou projeto ou tarefa')
  })

  it('marcar como lido guarda a data e o que ficou; o tipo igual ao do endereço não é gravado', async () => {
    const done = await call('saved_links', link, 'mudar_link', {
      situacao: 'lido',
      o_que_ficou: 'Uma linha.',
      tipo: 'ver',
    })
    expect(done.patch).toEqual({
      read_at: '2026-12-26T15:00:00.000Z',
      takeaway: 'Uma linha.',
      medium: null,
    })
    expect(JSON.parse(done.text)).toMatchObject({ link: { situacao: 'visto', o_que_ficou: 'Uma linha.' } })
    const again = await call('saved_links', { ...link, read_at: '2026-12-02T12:00:00Z' }, 'mudar_link', {
      situacao: 'lido',
    })
    expect(again.patch).toBeUndefined()
    expect(again.text).toContain('sem_mudanca')
  })

  it('recusa o que ficou de um link não lido, e atalho não é lido', async () => {
    const early = await call('saved_links', link, 'mudar_link', { o_que_ficou: 'Cedo' })
    expect([early.refused, early.patch]).toEqual([true, undefined])
    const key = await call('saved_links', { ...link, kind: 'shortcut' }, 'mudar_link', { situacao: 'lido' })
    expect([key.refused, key.patch]).toEqual([true, undefined])
  })
})
