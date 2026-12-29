/**
 * Supabase falso, em memória, para testes de tela. Cobre só o que o app usa do
 * construtor de consultas (select, insert, update, filtros, order, range, single) e rpc.
 * Cada tabela é uma lista de linhas; as funções do banco são registradas por nome.
 */
type Row = Record<string, unknown>
type Result = {
  data: unknown
  error: { message: string; code?: string; hint?: string } | null
  status?: number
}

/** Como o supabase-js responde quando a rede cai no meio do pedido. */
const NETWORK_ERROR: Result = {
  data: null,
  error: { message: 'TypeError: Failed to fetch', code: '' },
  status: 0,
}

export type FakeDb = {
  tables: Record<string, Row[]>
  rpc: Record<string, (args: Record<string, unknown>) => unknown>
  /** Edge Functions falsas, pelo caminho (ex.: 'google-oauth/start'). */
  functions: Record<string, (body: unknown) => unknown>
  /** Faz a próxima operação na tabela falhar (para testar estados de erro). */
  failNext: Record<string, string | undefined>
  /** Simula a rede caída: todo pedido falha como fetch sem resposta. */
  networkDown?: boolean
  /** O próximo pedido é feito, mas a resposta se perde no caminho. */
  loseResponse?: boolean
  /** "hint" do erro simulado (ex.: workspace_has_items). */
  failHint?: string
  calls: { table: string; op: string; payload?: unknown }[]
  /** O conteúdo guardado no Storage, por `bucket/caminho`. */
  stored: Map<string, { body: Blob; created_at: string }>
}

export function createFakeDb(): FakeDb {
  return { tables: {}, rpc: {}, functions: {}, failNext: {}, calls: [], stored: new Map() }
}

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select'
  private payload: Row | undefined
  private filters: ((row: Row) => boolean)[] = []
  private sort: { column: string; ascending: boolean }[] = []
  private page: [number, number] | undefined
  private one = false

  private db: FakeDb
  private table: string

  constructor(db: FakeDb, table: string) {
    this.db = db
    this.table = table
  }

  select() {
    return this
  }
  insert(row: Row) {
    this.op = 'insert'
    this.payload = row
    return this
  }
  upsert(rows: Row[]) {
    this.op = 'upsert'
    this.payload = rows as unknown as Row
    return this
  }
  update(patch: Row) {
    this.op = 'update'
    this.payload = patch
    return this
  }
  delete() {
    this.op = 'delete'
    return this
  }
  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value)
    return this
  }
  is(column: string, value: unknown) {
    this.filters.push((row) => (row[column] ?? null) === value)
    return this
  }
  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]))
    return this
  }
  gte(column: string, value: string | number) {
    this.filters.push(
      (row) => row[column] !== null && row[column] !== undefined && (row[column] as string) >= value,
    )
    return this
  }
  lt(column: string, value: string | number) {
    this.filters.push((row) => row[column] != null && (row[column] as string) < value)
    return this
  }
  not(column: string, operator: 'is', value: null) {
    void operator
    this.filters.push((row) => (row[column] ?? null) !== value)
    return this
  }
  /** Só o que o app usa: `coluna.is.null` e `coluna.gte.valor`, separados por vírgula. */
  or(expression: string) {
    const tests = expression.split(',').map((part) => {
      const [column = '', operator, ...rest] = part.split('.')
      const value = rest.join('.')
      if (operator === 'is' && value === 'null') return (row: Row) => (row[column] ?? null) === null
      if (operator === 'gte') return (row: Row) => row[column] != null && (row[column] as string) >= value
      throw new Error(`O banco de teste não entende "${part}".`)
    })
    this.filters.push((row) => tests.some((test) => test(row)))
    return this
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.sort.push({ column, ascending: options?.ascending ?? true })
    return this
  }
  range(from: number, to: number) {
    this.page = [from, to]
    return this
  }
  limit(count: number) {
    this.page = [0, count - 1]
    return this
  }
  single() {
    this.one = true
    return this
  }

  private run(): Result {
    const { db } = this
    const lost = db.loseResponse
    db.loseResponse = false
    const result = this.answer()
    return lost ? NETWORK_ERROR : result
  }

  private answer(): Result {
    const { db, table } = this
    db.calls.push({ table, op: this.op, payload: this.payload })
    if (db.networkDown) return NETWORK_ERROR
    const failure = db.failNext[table]
    if (failure) {
      db.failNext[table] = undefined
      const hint = db.failHint
      db.failHint = undefined
      return { data: null, error: { message: failure, hint } }
    }
    const rows = (db.tables[table] ??= [])
    let result: Row[]
    if (this.op === 'insert' || this.op === 'upsert') {
      const sent = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[]
      if (this.op === 'insert' && sent.some((item) => rows.some((row) => row.id === item.id && item.id)))
        return {
          data: null,
          error: { message: 'duplicate key value violates unique constraint', code: '23505' },
        }
      const now = new Date().toISOString()
      result = sent.map((item) => {
        const found = rows.find((row) => row.id === item.id)
        if (found && item.id) return Object.assign(found, item, { updated_at: now })
        const row = {
          user_id: 'u1',
          archived_at: null,
          deleted_at: null,
          created_at: now,
          updated_at: now,
          ...COLUMN_DEFAULTS[table],
          ...(table === 'ideas' ? { looked_at: now } : {}),
          ...item,
        }
        rows.push(row)
        return row
      })
    } else if (this.op === 'update') {
      result = rows.filter((row) => this.filters.every((f) => f(row)))
      const check = CHECKS[table]
      const broken = check ? result.some((row) => !check({ ...row, ...this.payload })) : false
      if (broken) return { data: null, error: { message: 'violates check constraint', code: '23514' } }
      for (const row of result) Object.assign(row, this.payload, { updated_at: new Date().toISOString() })
    } else {
      result = rows.filter((row) => this.filters.every((f) => f(row)))
      if (this.op === 'delete') db.tables[table] = rows.filter((row) => !result.includes(row))
    }
    if (this.sort.length)
      result = [...result].sort((a, b) => {
        for (const { column, ascending } of this.sort) {
          const [x, y] = [a[column] as string, b[column] as string]
          if (x !== y) return (x < y ? -1 : 1) * (ascending ? 1 : -1)
        }
        return 0
      })
    if (this.page) result = result.slice(this.page[0], this.page[1] + 1)
    const copy = result.map((row) => ({ ...row }))
    if (this.one) {
      return copy.length === 1
        ? { data: copy[0], error: null }
        : { data: null, error: { message: 'esperava uma linha', code: 'PGRST116' } }
    }
    return { data: copy, error: null }
  }

  then<A = Result, B = never>(
    onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onFulfilled, onRejected)
  }
}

/** Regras (check) do banco que a sincronização precisa respeitar. */
const CHECKS: Record<string, (row: Row) => boolean> = {
  project_decisions: (row) =>
    (row.choice == null) === (row.decided_at == null) &&
    (row.choice == null || (row.options as unknown[]).includes(row.choice)),
  food_entries: (row) => row.dish_id == null || row.place === 'home' || row.place === 'leftover',
  tasks: (row) => row.status === undefined || (row.status === 'done') === (row.completed_at != null),
  events: (row) =>
    row.all_day
      ? row.starts_on != null && row.ends_on != null && row.starts_at == null && row.ends_at == null
      : row.starts_at != null && row.ends_at != null && row.starts_on == null && row.ends_on == null,
}

/** Defaults das colunas, como no banco (só o que o código lê sem checar). */
const COLUMN_DEFAULTS: Record<string, Row> = {
  projects: { description: '', stack: [], links: [], wip_limit: null },
  project_decisions: {
    milestone_id: null,
    options: [],
    choice: null,
    reason: '',
    due_on: null,
    decided_at: null,
  },
  project_files: { mime: '' },
  ideas: {
    notes: '',
    stage: 'captured',
    project_id: null,
    task_id: null,
    became_at: null,
  },
  saved_links: { kind: 'read', notes: '', takeaway: '', medium: null, read_at: null, position: 0 },
  food_meals: { icon: 'prato', position: 0, hidden: false },
  food_dishes: { items: [], servings: 1, prep_minutes: null, freezer: false },
  food_entries: {
    place: 'home',
    dish_id: null,
    items: null,
    portions: 1,
    eaten_at: null,
    kcal: null,
    protein: null,
    carbs: null,
    fat: null,
    partial: false,
    thawed_at: null,
  },
  food_groceries: { week: null, got: false, manual: false, section: null, amount: null },
  notes: { title: '', content: '', tags: [], favorite: false, folder_id: null },
  workouts: { focus: '', exercises: [], position: 0 },
  study_courses: { kind: 'online', art: 'livros', lessons: [], position: 0 },
  study_sessions: { lesson_id: null, paused_at: null, paused_ms: 0, finished_at: null, completed: false },
  workout_sessions: { plan: [], entries: [], notes: '', finished_at: null },
  habits: { frequency: 'daily', source: 'manual', remind_at: null, pauses: [] },
  goals: { habit_id: null, project_id: null, ends_on: null },
  events: {
    all_day: false,
    starts_at: null,
    ends_at: null,
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    remind_before: null,
    remind_before_2: null,
    recurrence: null,
    recurrence_until: null,
    recurrence_skip: [],
    course_id: null,
  },
}

/** O Storage que o app usa: enviar, listar, apagar e o endereço assinado. */
function fakeBucket(db: FakeDb, bucket: string) {
  const at = (path: string) => `${bucket}/${path}`
  const answer = <T>(op: string, payload: unknown, run: () => T) => {
    db.calls.push({ table: `storage:${bucket}`, op, payload })
    const failure = db.networkDown ? 'Failed to fetch' : db.failNext[`storage:${bucket}`]
    if (!db.networkDown) db.failNext[`storage:${bucket}`] = undefined
    return Promise.resolve(
      failure ? { data: null, error: { message: failure } } : { data: run(), error: null },
    )
  }
  return {
    upload: (path: string, body: Blob) =>
      answer('upload', path, () => {
        db.stored.set(at(path), { body, created_at: new Date().toISOString() })
        return { path }
      }),
    remove: (paths: string[]) =>
      answer('remove', paths, () => {
        for (const path of paths) db.stored.delete(at(path))
        return []
      }),
    list: (folder: string) =>
      answer('list', folder, () =>
        [...db.stored]
          .filter(([path]) => path.startsWith(at(`${folder}/`)))
          .map(([path, { created_at }]) => ({ name: path.split('/').at(-1), created_at })),
      ),
    download: (path: string) => {
      const found = db.stored.get(at(path))
      return found || db.networkDown || db.failNext[`storage:${bucket}`]
        ? answer('download', path, () => found?.body)
        : Promise.resolve({ data: null, error: { message: 'Object not found' } })
    },
    createSignedUrl: (path: string, seconds: number) =>
      answer('sign', path, () => ({
        signedUrl: `https://arquivos.test/${path}?vence=${seconds}`,
      })),
  }
}

/** Cliente com a mesma forma que getSupabase() devolve, ligado ao banco falso. */
export function fakeClient(db: FakeDb, auth: unknown) {
  return {
    auth,
    from: (table: string) => new Query(db, table),
    storage: { from: (bucket: string) => fakeBucket(db, bucket) },
    functions: {
      invoke: async (name: string, options: { body?: unknown } = {}) => {
        db.calls.push({ table: `fn:${name}`, op: 'invoke', payload: options.body })
        if (db.networkDown)
          return { data: null, error: { message: 'Failed to send a request to the Edge Function' } }
        const fn = db.functions[name]
        if (!fn) return { data: null, error: { message: `função ${name} não registrada` } }
        try {
          return { data: await fn(options.body), error: null }
        } catch (error) {
          return { data: null, error: { message: (error as Error).message } }
        }
      },
    },
    rpc: (name: string, args: Record<string, unknown> = {}) => {
      const answer = (): Result => {
        db.calls.push({ table: `rpc:${name}`, op: 'rpc', payload: args })
        if (db.networkDown) return NETWORK_ERROR
        const fn = db.rpc[name]
        if (!fn) return { data: null, error: { message: `rpc ${name} não registrada` } }
        try {
          return { data: fn(args), error: null }
        } catch (error) {
          return { data: null, error: { message: (error as Error).message } }
        }
      }
      let page: [number, number] | undefined
      // A função já devolve na ordem certa; aqui só se corta a página pedida.
      const call = {
        order: () => call,
        range: (from: number, to: number) => {
          page = [from, to]
          return call
        },
        then: <A = Result, B = never>(
          onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
          onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
        ) =>
          Promise.resolve()
            .then(answer)
            .then((result) =>
              page && Array.isArray(result.data)
                ? { ...result, data: result.data.slice(page[0], page[1] + 1) }
                : result,
            )
            .then(onFulfilled, onRejected),
      }
      return call
    },
  }
}
