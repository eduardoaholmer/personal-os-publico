import { same } from '@/lib/sync/merge'

import { rowsOf, textOf } from './format'
import { type Row, type Rows, type TableName, TABLES } from './tables'

/**
 * A volta de uma cópia, sem tocar na rede: o que falta no app, o que está diferente e quais linhas gravar.
 * Nada do que só existe no app é mexido, e nada é apagado.
 */

/**
 * O que fazer quando a linha cita alguém que não está no app:
 * - `bring`: traz junto, direto para a lixeira, se era lá que estava na cópia (a ficha de um treino feito);
 * - `follow`: a linha só vem se ele vier (os dias de um hábito que foi excluído não voltam sozinhos);
 * - `clear`: a linha vem sem a citação.
 */
type Ref = { column: string; to: TableName; or: 'bring' | 'follow' | 'clear' }
const space: Ref = { column: 'workspace_id', to: 'workspaces', or: 'bring' }
const REFS: Partial<Record<TableName, Ref[]>> = {
  study_courses: [space],
  projects: [space],
  milestones: [{ column: 'project_id', to: 'projects', or: 'follow' }],
  project_decisions: [
    { column: 'project_id', to: 'projects', or: 'follow' },
    { column: 'milestone_id', to: 'milestones', or: 'clear' },
  ],
  project_files: [{ column: 'project_id', to: 'projects', or: 'follow' }],
  tasks: [
    space,
    { column: 'parent_id', to: 'tasks', or: 'follow' },
    { column: 'project_id', to: 'projects', or: 'clear' },
    { column: 'milestone_id', to: 'milestones', or: 'clear' },
    { column: 'course_id', to: 'study_courses', or: 'clear' },
  ],
  events: [space, { column: 'course_id', to: 'study_courses', or: 'clear' }],
  note_folders: [space],
  notes: [space, { column: 'folder_id', to: 'note_folders', or: 'clear' }],
  ideas: [
    space,
    { column: 'project_id', to: 'projects', or: 'clear' },
    { column: 'task_id', to: 'tasks', or: 'clear' },
  ],
  saved_links: [space],
  habits: [space],
  habit_logs: [{ column: 'habit_id', to: 'habits', or: 'follow' }],
  goals: [
    space,
    { column: 'habit_id', to: 'habits', or: 'bring' },
    { column: 'project_id', to: 'projects', or: 'bring' },
  ],
  workouts: [space],
  workout_sessions: [space, { column: 'workout_id', to: 'workouts', or: 'bring' }],
  study_sessions: [{ column: 'course_id', to: 'study_courses', or: 'bring' }],
  food_entries: [
    { column: 'meal_id', to: 'food_meals', or: 'bring' },
    { column: 'dish_id', to: 'food_dishes', or: 'bring' },
  ],
  finance_entries: [
    { column: 'account_id', to: 'finance_accounts', or: 'bring' },
    { column: 'pays_card_id', to: 'finance_accounts', or: 'bring' },
    { column: 'category_id', to: 'finance_categories', or: 'bring' },
    { column: 'bill_id', to: 'finance_bills', or: 'bring' },
  ],
}

/** O app cria estes sozinho numa conta nova: com o mesmo nome, é o mesmo, ainda que o id seja outro. */
const SAME_BY_NAME: TableName[] = ['workspaces', 'food_meals', 'finance_categories']

/** Onde o app só aceita (ou só faz sentido) um: o que já existe por esta chave não entra de novo. */
const KEYS: Partial<Record<TableName, { of: string[]; trashed?: true }>> = {
  finance_entries: { of: ['account_id', 'import_key'], trashed: true },
  habit_logs: { of: ['habit_id', 'day'] },
  food_groceries: { of: ['week', 'key'] },
  entity_links: { of: ['source_type', 'source_id', 'target_type', 'target_id'] },
  widget_layouts: { of: ['breakpoint'] },
}

/** Voltam em silêncio: a pessoa não os reconhece como itens. */
const QUIET = new Set<TableName>(['entity_links', 'widget_layouts'])
/** Diferença nestas colunas não é diferença para quem usa. */
const IGNORED = new Set(['updated_at', 'created_at', 'position', 'deleted_at', 'user_id'])

export type Difference = { file: Row; app: Row }
export type TablePlan = { name: TableName; missing: Row[]; different: Difference[] }
export type Plan = {
  /** A cópia com os ids do app onde os dois falam do mesmo espaço, refeição ou categoria. */
  copy: Rows
  app: Rows
  tables: TablePlan[]
}

const byId = (rows: Row[]) => new Map(rows.map((row) => [row.id, row]))
const alive = (row: Row) => !row.deleted_at

function align(copy: Rows, app: Rows): Rows {
  const alias = new Map<string, string>()
  for (const table of SAME_BY_NAME) {
    const known = byId(rowsOf(app, table))
    const named = new Map(
      rowsOf(app, table)
        .filter(alive)
        .map((row) => [textOf(row, 'name').toLocaleLowerCase('pt-BR'), row.id]),
    )
    const own = byId(rowsOf(copy, table))
    for (const row of rowsOf(copy, table)) {
      if (known.has(row.id)) continue
      const twin = named.get(textOf(row, 'name').toLocaleLowerCase('pt-BR'))
      // Se o do app também está na cópia, são dois itens diferentes que só têm o mesmo nome.
      if (twin && !own.has(twin)) alias.set(row.id, twin)
    }
  }
  if (!alias.size) return copy
  const swap = (table: TableName, row: Row): Row => {
    const next: Row = { ...row, id: alias.get(row.id) ?? row.id }
    for (const { column } of REFS[table] ?? []) {
      const id = next[column]
      if (typeof id === 'string') next[column] = alias.get(id) ?? id
    }
    return next
  }
  return Object.fromEntries(
    TABLES.map(({ name }) => [name, rowsOf(copy, name).map((row) => swap(name, row))]),
  )
}

const changed = (file: Row, app: Row) =>
  !alive(app) ||
  Object.keys(file).some(
    (column) => !IGNORED.has(column) && column in app && !same(file[column], app[column]),
  )

function keysOf(table: TableName, rows: Row[]): (row: Row) => boolean {
  const rule = KEYS[table]
  if (!rule) return () => false
  const keyOf = (row: Row) => {
    const values = rule.of.map((column) => row[column])
    return values.some((value) => value === null || value === undefined) ? null : JSON.stringify(values)
  }
  const taken = new Set(rows.filter((row) => rule.trashed || alive(row)).map(keyOf))
  return (row) => {
    const key = keyOf(row)
    return key !== null && taken.has(key)
  }
}

export function compare(file: Rows, app: Rows): Plan {
  const copy = align(file, app)
  const tables = TABLES.filter(({ name }) => file[name]).map(({ name }): TablePlan => {
    const known = byId(rowsOf(app, name))
    const repeated = keysOf(name, rowsOf(app, name))
    const plan: TablePlan = { name, missing: [], different: [] }
    for (const row of rowsOf(copy, name).filter(alive)) {
      const found = known.get(row.id)
      if (!found) {
        if (!repeated(row)) plan.missing.push(row)
      } else if (!QUIET.has(name) && changed(row, found)) plan.different.push({ file: row, app: found })
    }
    return plan
  })
  // O que não tem onde ficar (a parte de uma tarefa excluída) sai já daqui: a tela só promete o que volta.
  const coming = new Map(
    writesOf({ copy, app, tables }, 'file', '').map(({ name, rows }) => [
      name,
      new Set(rows.map((row) => row.id)),
    ]),
  )
  return {
    copy,
    app,
    tables: tables.map(({ name, missing, different }) => ({
      name,
      missing: missing.filter((row) => coming.get(name)?.has(row.id)),
      different: different.filter(({ file: row }) => coming.get(name)?.has(row.id)),
    })),
  }
}

export type Keep = 'app' | 'file'
export type Write = { name: TableName; rows: Row[] }

/** As linhas a gravar, na ordem em que o banco aceita: quem é citado vem antes. */
export function writesOf({ copy, app, tables }: Plan, keep: Keep, now: string): Write[] {
  /** Como cada tabela vai ficar, para conferir as citações. */
  const after = new Map(TABLES.map(({ name }) => [name, byId(rowsOf(app, name))]))
  const writes = new Map<TableName, Row[]>(TABLES.map(({ name }) => [name, []]))
  const fromCopy = new Map<TableName, Map<string, Row>>()
  const inCopy = (table: TableName, id: string) => {
    let rows = fromCopy.get(table)
    if (!rows) fromCopy.set(table, (rows = byId(rowsOf(copy, table))))
    return rows.get(id)
  }

  function put(table: TableName, row: Row): boolean {
    const next = { ...row }
    for (const { column, to, or } of REFS[table] ?? []) {
      const id = next[column]
      if (typeof id !== 'string' || after.get(to)?.has(id)) continue
      const parent = or === 'bring' ? inCopy(to, id) : undefined
      if (parent && put(to, { ...parent, deleted_at: now })) continue
      // Espaço, curso, ficha e refeição são obrigatórios: sem eles a linha não tem onde ficar.
      if (or === 'follow' || (or === 'bring' && !OPTIONAL.has(column))) return false
      next[column] = null
    }
    agree(table, next)
    after.get(table)?.set(next.id, next)
    writes.get(table)?.push(next)
    return true
  }

  /** Tarefa e projeto ficam no mesmo espaço; marco e tarefa, no mesmo projeto; nota e pasta também. */
  function agree(table: TableName, row: Row) {
    const get = (to: TableName, column: string) => after.get(to)?.get(textOf(row, column))
    const home =
      table === 'tasks'
        ? get('projects', 'project_id')
        : table === 'notes'
          ? get('note_folders', 'folder_id')
          : null
    if (home) row.workspace_id = home.workspace_id
    // A pasta que já existe não muda de espaço: as notas de hoje estão dentro dela.
    const folder = table === 'note_folders' ? after.get(table)?.get(row.id) : null
    if (folder) row.workspace_id = folder.workspace_id
    if ('milestone_id' in row && row.milestone_id) {
      if (get('milestones', 'milestone_id')?.project_id !== row.project_id) row.milestone_id = null
    }
  }

  for (const { name, missing, different } of tables) {
    const rows = [...missing, ...(keep === 'file' ? different.map(({ file }) => file) : [])]
    // Numa tabela que cita a si mesma (subtarefas), a tarefa vai antes das partes dela.
    const first = rows.filter((row) => !row.parent_id)
    for (const row of [...first, ...rows.filter((row) => row.parent_id)]) put(name, row)
  }
  return TABLES.flatMap(({ name }) => {
    const rows = writes.get(name) ?? []
    return rows.length ? [{ name, rows }] : []
  })
}

/** Citações que podem ficar vazias quando nem a cópia tem o outro lado. */
const OPTIONAL = new Set(['dish_id', 'account_id', 'pays_card_id', 'category_id', 'bill_id'])
