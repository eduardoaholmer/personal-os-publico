import { describe, expect, expectTypeOf, it } from 'vitest'

import { type Database } from '@/lib/database.types'
import { readZip, writeZip, ZipError } from '@/lib/zip'

import { compare, writesOf } from './compare'
import { overdue } from './due'
import { fileName, uniquePaths, withoutOwner } from './format'
import { copyName, packFinance, packMain } from './pack'
import { openCopy } from './restore'
import { isLocked, lock, unlock, WrongPassword } from './secret'
import { sheetsOf } from './sheets'
import { summarize } from './summary'
import { BOLTS, type Row, type Rows, type TableName, TABLES } from './tables'

const NOW = '2026-12-27T12:00:00.000Z'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const row = (n: number, fields: Record<string, unknown> = {}): Row => ({
  id: id(n),
  deleted_at: null,
  created_at: `2026-12-01T00:00:${String(n % 60).padStart(2, '0')}+00:00`,
  updated_at: '2026-12-01T00:00:00+00:00',
  ...fields,
})
const space = row(1, { name: 'Pessoal' })
const task = (n: number, fields: Record<string, unknown> = {}) =>
  row(n, {
    workspace_id: id(1),
    parent_id: null,
    project_id: null,
    milestone_id: null,
    course_id: null,
    title: `Tarefa ${n}`,
    ...fields,
  })

const plan = (file: Rows, app: Rows) => compare(file, app)
const missing = (file: Rows, app: Rows) =>
  plan(file, app).tables.flatMap((table) => table.missing.map((item) => item.id))
const written = (file: Rows, app: Rows, keep: 'app' | 'file' = 'app') =>
  writesOf(plan(file, app), keep, NOW).flatMap(({ name, rows }) =>
    rows.map((item) => ({ table: name, ...item }) as Row & { table: string }),
  )

describe('o que está dentro da cópia', () => {
  const rows: Rows = {
    workspaces: [space],
    projects: [row(10, { workspace_id: id(1), name: 'Site/loja' })],
    note_folders: [row(20, { workspace_id: id(1), name: 'Casa' })],
    notes: [
      row(21, { title: 'Obra', content: 'Medidas', folder_id: id(20) }),
      row(22, { title: 'obra', content: 'Outra', folder_id: id(20) }),
      row(23, { title: '', content: '# Sem nome\nresto', folder_id: null }),
      row(24, { title: 'Velha', content: 'x', deleted_at: NOW }),
    ],
    tasks: [
      task(30, { title: '=SOMA(A1)', notes: 'a;b\n"c"' }),
      task(31, { title: 'Excluída', deleted_at: NOW }),
      task(32, { title: 'Parte dela', parent_id: id(31) }),
    ],
    project_files: [row(40, { project_id: id(10), name: 'planta.pdf' })],
    finance_accounts: [row(50, { name: 'Conta segreda' })],
    finance_entries: [
      row(51, { amount_cents: 1250, description: 'Padaria', kind: 'out', account_id: id(50) }),
    ],
  }
  const source = {
    rows,
    contents: new Map([[id(40), new Blob(['conteúdo'])]]),
    missing: [],
    withFiles: true,
    finance: 'apart' as const,
    now: NOW,
    timeZone: 'America/Sao_Paulo',
  }

  it('Finanças nunca entram no arquivo geral, e vice-versa', async () => {
    const main = packMain(source)
    for (const file of main) {
      const text = typeof file.data === 'string' ? file.data : await file.data.text()
      expect(text).not.toMatch(/segreda|Padaria|finance_/)
    }
    const money = JSON.parse(String(packFinance(source).find((file) => file.path === 'dados.json')?.data))
    expect(Object.keys(money.tabelas)).toEqual([
      'finance_accounts',
      'finance_categories',
      'finance_bills',
      'finance_entries',
    ])
  })

  it('as notas viram texto na pasta delas, sem uma apagar a outra', () => {
    expect(
      packMain(source)
        .map((file) => file.path)
        .filter((path) => path.startsWith('anotacoes')),
    ).toEqual(['anotacoes/Casa/Obra.md', 'anotacoes/Casa/obra (2).md', 'anotacoes/Sem nome.md'])
  })

  it('o arquivo do projeto vai com o nome dele, e os dados dizem onde está', () => {
    const files = packMain(source)
    const data = JSON.parse(String(files.find((file) => file.path === 'dados.json')?.data))
    expect(data.arquivos).toEqual({ [id(40)]: 'arquivos/Site loja/planta.pdf' })
    expect(files.some((file) => file.path === 'arquivos/Site loja/planta.pdf')).toBe(true)
  })

  it('a planilha não roda fórmula, protege o texto e deixa de fora o que foi excluído', () => {
    const tasks = String(sheetsOf(rows, 'America/Sao_Paulo').find((file) => /tarefas/.test(file.path))?.data)
    expect(tasks).toContain("'=SOMA(A1)")
    expect(tasks).toContain('"a;b\n""c"""')
    expect(tasks).not.toContain('Excluída')
    expect(tasks).not.toContain('Parte dela')
  })

  it('nomes que nenhum sistema recusa', () => {
    expect([
      fileName('a/b:c?', 'x'),
      fileName('..', 'x'),
      fileName('CON', 'x'),
      fileName('fim. ', 'x'),
      fileName('Pão', 'x'),
    ]).toEqual(['a b c', 'x', 'x', 'fim', 'Pão'])
    const path = uniquePaths()
    expect([path('p', 'Nota', '.md'), path('p', 'nota', '.md')]).toEqual(['p/Nota.md', 'p/nota (2).md'])
    expect(copyName('financas', '2026-12-28T01:00:00Z', 'America/Sao_Paulo', true)).toBe(
      'personal-os-financas-2026-12-27.cofre',
    )
  })

  it('o dono não vai no arquivo', () => {
    expect(withoutOwner(row(1, { user_id: 'alguém' }))).not.toHaveProperty('user_id')
  })

  it('nenhuma tabela da pessoa fica esquecida fora da cópia', () => {
    type Tables = Database['public']['Tables']
    type Owned = {
      [Name in keyof Tables]: 'user_id' extends keyof Tables[Name]['Row'] ? Name : never
    }[keyof Tables]
    /** O histórico, as ligações com o Google e o GitHub e os aparelhos com lembrete são desta conta, e não vão. */
    type Left = 'activity' | 'calendar_links' | 'project_repos' | 'push_subscriptions'
    expectTypeOf<Exclude<Owned, TableName>>().toEqualTypeOf<Left>()
  })

  it('todo módulo com ferrolho tem o que copiar', () => {
    for (const bolt of BOLTS) expect(TABLES.some((table) => table.module === bolt)).toBe(true)
  })

  it('a volta lê o mesmo que a ida gravou, e recusa o resto', async () => {
    const zip = await writeZip(packMain(source))
    const copy = await openCopy(new File([zip], 'copia.zip'))
    expect(copy.data.parte).toBe('geral')
    expect(copy.data.tabelas.tasks).toHaveLength(3)
    expect(await copy.entries.get('arquivos/Site loja/planta.pdf')?.text()).toBe('conteúdo')

    await expect(openCopy(new File(['não é zip'], 'foto.zip'))).rejects.toThrow(/danificado/)
    const other = await writeZip([{ path: 'dados.json', data: '{"formato":"outro"}' }])
    await expect(openCopy(new File([other], 'x.zip'))).rejects.toThrow(/não é uma cópia/)
    const newer = await writeZip([
      { path: 'dados.json', data: '{"formato":"personal-os","versao":99,"tabelas":{}}' },
    ])
    await expect(openCopy(new File([newer], 'x.zip'))).rejects.toThrow(/versão mais nova/)
    const broken = await writeZip([
      { path: 'dados.json', data: '{"formato":"personal-os","versao":1,"tabelas":{"tasks":[{"id":"1"}]}}' },
    ])
    await expect(openCopy(new File([broken], 'x.zip'))).rejects.toThrow(/mudado por fora/)
    await expect(readZip(new Blob(['x']))).rejects.toBeInstanceOf(ZipError)
  })
})

describe('a senha do arquivo de Finanças', () => {
  it('só abre com a senha certa, com o acento de qualquer teclado', async () => {
    const locked = await lock(new Blob(['segredo']), 'pão de mel')
    expect(await isLocked(locked)).toBe(true)
    expect(await isLocked(new Blob(['PK']))).toBe(false)
    expect(await locked.text()).not.toContain('segredo')
    expect(await (await unlock(locked, 'pão de mel'.normalize('NFD'))).text()).toBe('segredo')
    await expect(unlock(locked, 'pao de mel')).rejects.toBeInstanceOf(WrongPassword)
  })
})

describe('trazer de volta', () => {
  it('só entra o que falta; o que é só do app não aparece', () => {
    const file = { workspaces: [space], tasks: [task(30), task(31)] }
    const app = { workspaces: [space], tasks: [task(30), task(99, { title: 'Nova' })] }
    expect(missing(file, app)).toEqual([id(31)])
    expect(written(file, app).map((item) => item.id)).toEqual([id(31)])
  })

  it('posição e horário de gravação não são diferença; o resto é', () => {
    const app = { workspaces: [space], tasks: [task(30), task(31)] }
    const file = {
      workspaces: [space],
      tasks: [task(30, { position: 9, updated_at: NOW }), task(31, { title: 'Outro nome' })],
    }
    const [, tasks] = plan(file, app).tables
    expect(tasks?.different.map((pair) => pair.file.id)).toEqual([id(31)])
    expect(written(file, app, 'app')).toEqual([])
    expect(written(file, app, 'file').map((item) => item.title)).toEqual(['Outro nome'])
  })

  it('o que está na lixeira do app é diferente, e só sai de lá com a versão do arquivo', () => {
    const file = { workspaces: [space], tasks: [task(30)] }
    const app = { workspaces: [space], tasks: [task(30, { deleted_at: NOW })] }
    expect(missing(file, app)).toEqual([])
    expect(written(file, app, 'app')).toEqual([])
    expect(written(file, app, 'file')).toMatchObject([{ id: id(30), deleted_at: null }])
    expect(summarize(plan(file, app))).toMatchObject([
      { module: 'tasks', inApp: 0, trashed: 1, different: ['Tarefa 30, na lixeira'], cells: ['different'] },
    ])
  })

  it('o que já estava na lixeira da cópia não volta', () => {
    const file = {
      workspaces: [space],
      habits: [row(60, { workspace_id: id(1), name: 'Ler', deleted_at: NOW })],
      habit_logs: [row(61, { habit_id: id(60), day: '2026-12-01' })],
      tasks: [task(30, { deleted_at: NOW }), task(31, { parent_id: id(30) })],
    }
    expect(missing(file, { workspaces: [space] })).toEqual([])
  })

  it('o que é preciso para a linha existir vem junto, para a lixeira', () => {
    const file = {
      workspaces: [space],
      workouts: [row(70, { workspace_id: id(1), name: 'Peito', deleted_at: '2026-11-01' })],
      workout_sessions: [row(71, { workspace_id: id(1), workout_id: id(70), started_at: NOW })],
    }
    expect(written(file, {}).map((item) => [item.table, item.deleted_at])).toEqual([
      ['workspaces', null],
      ['workouts', NOW],
      ['workout_sessions', null],
    ])
  })

  it('projeto que não existe mais é solto da tarefa; decisão dele não vem', () => {
    const gone = row(10, { workspace_id: id(1), name: 'Antigo', deleted_at: NOW })
    const file = {
      workspaces: [space],
      projects: [gone],
      milestones: [row(11, { project_id: id(10), title: 'Marco' })],
      project_decisions: [row(12, { project_id: id(10), milestone_id: id(11), question: 'Qual?' })],
      tasks: [task(30, { project_id: id(10), milestone_id: id(11) })],
    }
    expect(written(file, { workspaces: [space] })).toMatchObject([
      { id: id(30), project_id: null, milestone_id: null },
    ])
  })

  it('a tarefa segue o espaço em que o projeto está hoje, e o marco só fica se for dele', () => {
    const other = row(2, { name: 'Trabalho' })
    const file = {
      workspaces: [space, other],
      projects: [row(10, { workspace_id: id(1), name: 'Site' })],
      milestones: [row(11, { project_id: id(10), title: 'Marco' })],
      tasks: [task(30, { project_id: id(10), milestone_id: id(11) })],
    }
    const app = {
      workspaces: [space, other],
      projects: [row(10, { workspace_id: id(2), name: 'Site' }), row(13, { workspace_id: id(2), name: 'B' })],
      milestones: [row(11, { project_id: id(13), title: 'Marco' })],
    }
    expect(written(file, app)).toMatchObject([
      { id: id(30), workspace_id: id(2), project_id: id(10), milestone_id: null },
    ])
  })

  it('a pasta que mudou de espaço volta ao nome antigo, mas fica onde está', () => {
    const folder = (space: number, name: string) => row(20, { workspace_id: id(space), name })
    const both = { workspaces: [space, row(2, { name: 'Trabalho' })] }
    const file = {
      ...both,
      note_folders: [folder(1, 'Casa')],
      notes: [row(21, { workspace_id: id(1), folder_id: id(20) })],
    }
    const app = { ...both, note_folders: [folder(2, 'Reforma')] }
    expect(written(file, app, 'file')).toMatchObject([
      { table: 'note_folders', name: 'Casa', workspace_id: id(2) },
      { table: 'notes', workspace_id: id(2), folder_id: id(20) },
    ])
  })

  it('a tarefa é gravada antes das partes dela', () => {
    const file = { workspaces: [space], tasks: [task(30, { parent_id: id(31) }), task(31)] }
    expect(written(file, { workspaces: [space] }).map((item) => item.id)).toEqual([id(31), id(30)])
  })

  it('numa conta nova, os espaços e as refeições do app são os mesmos da cópia', () => {
    const file = {
      workspaces: [space],
      food_meals: [row(80, { name: 'Almoço' })],
      food_entries: [row(81, { meal_id: id(80), dish_id: null, day: '2026-12-02' })],
      tasks: [task(30)],
    }
    const app = {
      workspaces: [row(5, { name: 'pessoal' })],
      food_meals: [row(85, { name: 'Almoço' })],
    }
    const rows = written(file, app)
    expect(rows.map((item) => item.table)).toEqual(['tasks', 'food_entries'])
    expect(rows).toMatchObject([{ workspace_id: id(5) }, { meal_id: id(85) }])
  })

  it('dois espaços com o mesmo nome continuam dois', () => {
    const twin = row(2, { name: 'Pessoal' })
    const file = { workspaces: [space, twin], tasks: [task(30, { workspace_id: id(2) })] }
    expect(written(file, { workspaces: [space] })).toMatchObject([
      { table: 'workspaces', id: id(2) },
      { table: 'tasks', workspace_id: id(2) },
    ])
  })

  it('o mesmo lançamento importado e o mesmo dia do hábito não entram duas vezes', () => {
    const entry = (n: number, fields = {}) =>
      row(n, {
        account_id: id(50),
        import_key: 'abc',
        category_id: null,
        bill_id: null,
        pays_card_id: null,
        ...fields,
      })
    const money = { finance_accounts: [row(50, { name: 'Conta' })] }
    expect(
      missing(
        { ...money, finance_entries: [entry(51)] },
        { ...money, finance_entries: [entry(52, { deleted_at: NOW })] },
      ),
    ).toEqual([])
    const by = { finance_entries: [entry(51, { import_key: null }), entry(53, { import_key: null })] }
    expect(missing({ ...money, ...by }, money)).toHaveLength(2)

    const habits = { workspaces: [space], habits: [row(60, { workspace_id: id(1), name: 'Ler' })] }
    const log = (n: number) => row(n, { habit_id: id(60), day: '2026-12-01' })
    expect(missing({ ...habits, habit_logs: [log(61)] }, { ...habits, habit_logs: [log(62)] })).toEqual([])
  })

  it('o resumo fala dos itens pelo nome e junta quadrinhos quando são muitos', () => {
    const habits = { workspaces: [space], habits: [row(60, { workspace_id: id(1), name: 'Ler' })] }
    const file = { ...habits, habit_logs: [row(61, { habit_id: id(60), day: '2026-12-01' })] }
    expect(summarize(plan(file, habits))).toMatchObject([
      { module: 'habits', inApp: 1, missing: ['Ler (1 de dezembro)'], different: [] },
    ])
    const many = Array.from({ length: 1000 }, (_, n) => task(n + 1000))
    const [tasks] = summarize(
      plan({ workspaces: [space], tasks: many }, { workspaces: [space], tasks: many.slice(1) }),
    )
    expect(tasks?.cells.length).toBeLessThanOrEqual(216)
    expect(tasks?.cells.filter((cell) => cell === 'missing')).toHaveLength(1)
  })
})

describe('quando lembrar', () => {
  const now = new Date(NOW)
  it('depois de 30 dias da última cópia, ou de um mês de uso sem nenhuma', () => {
    expect(overdue({ at: '2026-11-27T12:00:00Z' }, undefined, now)).toBeNull()
    expect(overdue({ at: '2026-11-26T12:00:00Z' }, undefined, now)).toBe(31)
    expect(overdue({}, '2026-12-20T12:00:00Z', now)).toBeNull()
    expect(overdue({}, '2026-10-01T12:00:00Z', now)).toBe('never')
    expect(overdue({}, undefined, now)).toBeNull()
  })
})
