import { localDb, type OutboxRow } from '@/lib/db'
import { getSupabase } from '@/lib/supabase'

import { type FieldConflict, mergeFields, same } from './merge'
import { isSensitive } from './sensitive'

/**
 * Fila de alterações (outbox). Toda escrita passa por aqui:
 * - entra na fila do aparelho (IndexedDB) e a tela já mostra a mudança (otimista);
 * - é enviada em ordem quando houver conexão, com espera crescente entre tentativas;
 * - atualização leva os campos mudados e o updated_at em que se baseou: se o registro
 *   mudou em outro aparelho, campos diferentes se juntam e o mesmo campo vira conflito.
 * Com conexão, quem chamou recebe a resposta do servidor (ou o erro, para desfazer na tela).
 * Sem conexão, recebe a versão local na hora e a fila envia depois.
 */

type Row = Record<string, unknown>
type PgError = { message: string; code?: string; hint?: string; details?: string }
type PgResult = { data: unknown; error: PgError | null; status?: number }
type Builder = PromiseLike<PgResult> & {
  eq(column: string, value: unknown): Builder
  select(columns?: string): Builder
}
type LooseClient = {
  from(table: string): {
    insert(row: Row): Builder
    update(patch: Row): Builder
    select(columns?: string): Builder
  }
  rpc(name: string, args?: Row): PromiseLike<PgResult>
}

export class SyncError extends Error {
  readonly retryable: boolean
  readonly code?: string
  readonly hint?: string
  readonly details?: string
  constructor(error: PgError, retryable: boolean) {
    super(error.message)
    this.name = 'SyncError'
    this.retryable = retryable
    this.code = error.code
    this.hint = error.hint
    this.details = error.details
  }
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

function failure(result: PgResult): SyncError {
  const error = result.error ?? { message: 'Resposta vazia do servidor.' }
  const { status } = result
  const network = status === 0 || /failed to fetch|networkerror|load failed|fetch failed/i.test(error.message)
  const transient =
    status !== undefined && (status >= 500 || status === 401 || status === 408 || status === 429)
  return new SyncError(error, isOffline() || network || transient || error.code === 'PGRST301')
}

function asSyncError(error: unknown): SyncError {
  if (error instanceof SyncError) return error
  // fetch que estoura (sem resposta) é rede: tenta de novo depois.
  return new SyncError({ message: error instanceof Error ? error.message : String(error) }, true)
}

export type OutboxItem = {
  id: string
  table: string
  kind: OutboxRow['kind']
  label: string
  trashed: boolean
  status: OutboxRow['status']
}

export type SyncConflict = {
  id: string
  table: string
  rowId: string
  label: string
  editedAt: string
  serverAt: string
  fields: FieldConflict[]
}

/** Uma alteração que ainda não subiu, com o registro como este aparelho o vê. */
export type PendingChange = {
  table: string
  id: string
  kind: OutboxRow['kind']
  payload: Row
  row: Row | null
}

export type OutboxSnapshot = {
  /** Itens que a pessoa reconhece (o histórico interno não entra na contagem). */
  items: OutboxItem[]
  conflicts: SyncConflict[]
  changes: PendingChange[]
  sending: boolean
  lastSyncedAt: number | null
}

/** Escritas internas que não aparecem na fila visível (os vínculos acompanham a edição da nota). */
const HIDDEN_TABLES = new Set(['activity', 'sync_note_links'])

let ops: OutboxRow[] = []
const shadows = new Map<string, Row>()
let userId: string | null = null
let seq = 0
let loading: Promise<void> | null = null
let persisting: Promise<unknown> = Promise.resolve()
const waiters = new Map<
  string,
  Array<{ resolve: (row: unknown) => void; reject: (error: unknown) => void }>
>()
const listeners = new Set<() => void>()
let running = false
let rerun = false
let inflight: string | null = null
let retryTimer: ReturnType<typeof setTimeout> | undefined
let attempt = 0
let lastSyncedAt: number | null = null
let replayed = new Set<string>()
let hooks: {
  onReplay?: (tables: Set<string>) => void
  onRejected?: (item: OutboxItem, error: SyncError) => void
} = {}

const owner = () => userId ?? 'local'
const rowKey = (table: string, id: string) => `${table}:${id}`
const mine = () => ops.filter((op) => op.user_id === owner())

function load(): Promise<void> {
  loading ??= (async () => {
    if (!localDb) return
    try {
      const [rows, saved] = await Promise.all([
        localDb.outbox.orderBy('seq').toArray(),
        localDb.shadows.toArray(),
      ])
      ops = [...rows, ...ops]
      seq = Math.max(seq, ...ops.map((op) => op.seq ?? 0))
      for (const shadow of saved) if (!shadows.has(shadow.key)) shadows.set(shadow.key, shadow.row)
      emit()
    } catch {
      // IndexedDB indisponível (navegação privada antiga): segue só em memória.
    }
  })()
  return loading
}

function persist(write: (db: NonNullable<typeof localDb>) => Promise<unknown>) {
  if (!localDb) return
  const db = localDb
  persisting = persisting.then(() => write(db)).catch(() => undefined)
}

/** Alteração de dado sensível leva o valor antigo junto: fica só na memória até ser enviada. */
const onDisk = (op: OutboxRow) =>
  op.table === 'activity'
    ? !isSensitive(op.payload.entity_type)
    : !isSensitive(op.table) || op.kind === 'insert'

function save(op: OutboxRow) {
  if (onDisk(op)) persist((db) => db.outbox.put({ ...op }))
}

function remove(op: OutboxRow) {
  ops = ops.filter((o) => o !== op)
  if (op.seq !== undefined) {
    const key = op.seq
    persist((db) => db.outbox.delete(key))
  }
}

function recordShadows(table: string, rows: Row[]) {
  const changed: { key: string; updated_at: string; row: Row }[] = []
  for (const row of rows) {
    if (typeof row.id !== 'string') continue
    const key = rowKey(table, row.id)
    const updatedAt = String(row.updated_at ?? '')
    const known = shadows.get(key)
    shadows.set(key, row)
    if (!known || String(known.updated_at ?? '') !== updatedAt)
      changed.push({ key, updated_at: updatedAt, row })
  }
  if (changed.length && !isSensitive(table)) persist((db) => db.shadows.bulkPut(changed))
}

function pendingFor(table: string, id: string) {
  return mine().filter((op) => op.kind !== 'rpc' && op.table === table && op.row_id === id)
}

/** O registro como este aparelho vê agora: servidor + alterações ainda na fila. */
function localRow(table: string, id: string): Row | null {
  const shadow = shadows.get(rowKey(table, id))
  let row: Row | null = shadow ? { ...shadow } : null
  for (const op of pendingFor(table, id)) row = { ...(row ?? {}), ...op.payload }
  return row
}

function itemOf(op: OutboxRow): OutboxItem {
  return {
    id: op.id,
    table: op.table,
    kind: op.kind,
    label: op.label,
    trashed: op.kind === 'update' && Boolean(op.payload.deleted_at),
    status: op.status,
  }
}

function build(): OutboxSnapshot {
  const visible = mine().filter((op) => !HIDDEN_TABLES.has(op.table))
  return {
    items: visible.map(itemOf),
    conflicts: visible
      .filter((op) => op.status === 'conflict' && op.conflict)
      .map((op) => ({
        id: op.id,
        table: op.table,
        rowId: op.row_id,
        label: op.label,
        editedAt: op.created_at,
        serverAt: String(op.conflict?.server.updated_at ?? ''),
        fields: op.conflict?.fields ?? [],
      })),
    changes: visible
      .filter((op) => op.status === 'pending')
      .map((op) => ({
        table: op.table,
        id: op.row_id,
        kind: op.kind,
        payload: op.payload,
        row: op.kind === 'rpc' ? null : localRow(op.table, op.row_id),
      })),
    sending: inflight !== null,
    lastSyncedAt,
  }
}

let snapshot: OutboxSnapshot = build()

function emit() {
  snapshot = build()
  for (const listener of listeners) listener()
}

export function subscribeOutbox(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const getOutboxSnapshot = () => snapshot

function wait(opId: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const list = waiters.get(opId) ?? []
    list.push({ resolve, reject })
    waiters.set(opId, list)
  })
}

function settle(opId: string, outcome: { row: unknown } | { error: unknown }) {
  const list = waiters.get(opId)
  if (!list) return
  waiters.delete(opId)
  for (const waiter of list) {
    if ('error' in outcome) waiter.reject(outcome.error)
    else waiter.resolve(outcome.row)
  }
}

const localResult = (op: OutboxRow) => (op.kind === 'rpc' ? null : localRow(op.table, op.row_id))

/** Sem conexão: quem esperava recebe a versão local; a fila envia depois. */
function releaseWaiters() {
  for (const op of mine()) if (waiters.has(op.id)) settle(op.id, { row: localResult(op) })
}

type Input = Pick<OutboxRow, 'kind' | 'table' | 'row_id' | 'payload' | 'label'>

async function enqueue(input: Input): Promise<unknown> {
  await load()
  const who = owner()
  const identity = (op: Pick<OutboxRow, 'kind' | 'table' | 'row_id'>) =>
    `${op.kind === 'rpc' ? 'rpc:' : ''}${op.table}:${op.row_id}`

  // Junta com a última alteração do mesmo registro (autosave gera muitas), desde que
  // nenhuma criação fique no meio: mudar a ordem poderia apontar para algo que ainda não existe.
  // Alteração que já foi enviada uma vez não recebe mais nada: ela pode ter chegado e só a
  // resposta ter se perdido, e o que se juntasse a ela sumiria na nova tentativa.
  if (input.kind !== 'insert') {
    for (let i = ops.length - 1; i >= 0; i--) {
      const op = ops[i]
      if (!op || op.user_id !== who) continue
      if (identity(op) === identity(input)) {
        const compatible =
          op.status === 'pending' &&
          op.id !== inflight &&
          (op.kind === 'rpc' || op.attempts === 0) &&
          (op.kind === input.kind || (op.kind === 'insert' && input.kind === 'update'))
        if (compatible) {
          if (input.kind === 'rpc') op.payload = input.payload
          else {
            const base = baseFor(input.table, input.row_id, input.payload)
            op.payload = { ...op.payload, ...input.payload }
            if (op.kind === 'update') op.base = { ...base, ...op.base }
          }
          if (input.label) op.label = input.label
          save(op)
          emit()
          flush()
          return wait(op.id)
        }
        break
      }
      if (op.kind === 'insert') break
    }
  }

  const shadow = input.kind === 'update' ? shadows.get(rowKey(input.table, input.row_id)) : undefined
  const op: OutboxRow = {
    seq: ++seq,
    id: crypto.randomUUID(),
    user_id: who,
    ...input,
    base: input.kind === 'update' ? baseFor(input.table, input.row_id, input.payload) : null,
    base_updated_at: shadow?.updated_at ? String(shadow.updated_at) : null,
    status: 'pending',
    conflict: null,
    attempts: 0,
    created_at: new Date().toISOString(),
  }
  ops.push(op)
  save(op)
  emit()
  const result = wait(op.id)
  flush()
  return result
}

/** O valor de cada campo como a pessoa via ao editar (servidor + o que já estava na fila). */
function baseFor(table: string, id: string, patch: Row): Row {
  const seen = localRow(table, id) ?? {}
  return Object.fromEntries(Object.keys(patch).map((field) => [field, seen[field] ?? null]))
}

const titleOf = (row: Row | null | undefined) =>
  [row?.title, row?.name, row?.description].find((text) => typeof text === 'string') ?? ''

export function queueInsert(table: string, row: Row & { id: string }, label = titleOf(row)) {
  return enqueue({ kind: 'insert', table, row_id: row.id, payload: row, label })
}

export function queueUpdate(table: string, id: string, patch: Row, label?: string) {
  const name = label ?? (titleOf(patch) || titleOf(localRow(table, id)))
  return enqueue({ kind: 'update', table, row_id: id, payload: patch, label: name })
}

/**
 * Chamada a uma função do banco. Com `key`, chamadas seguidas com a mesma chave viram uma
 * (servem para funções que gravam o estado inteiro, como vínculos de uma nota).
 */
export function queueRpc(name: string, args: Row, label: string, key: string = crypto.randomUUID()) {
  return enqueue({ kind: 'rpc', table: name, row_id: key, payload: args, label })
}

/**
 * Aplica sobre o que veio do servidor o que ainda está na fila deste aparelho, para uma busca
 * no meio da sincronização não desfazer o que a pessoa acabou de fazer. Guarda também a
 * versão do servidor de cada registro: é a base para mesclar campo a campo depois.
 */
export async function overlay<T extends { id: string }>(
  table: string,
  rows: T[],
  defaults: (payload: Row) => Row = (payload) => payload,
): Promise<T[]> {
  await load()
  recordShadows(table, rows)
  const pending = mine().filter((op) => op.kind !== 'rpc' && op.table === table)
  if (!pending.length) return rows
  const byId = new Map<string, Row>(rows.map((row) => [row.id, row]))
  for (const op of pending) {
    const current = byId.get(op.row_id)
    if (current) byId.set(op.row_id, { ...current, ...op.payload })
    else if (op.kind === 'insert')
      byId.set(op.row_id, {
        created_at: op.created_at,
        updated_at: op.created_at,
        deleted_at: null,
        archived_at: null,
        ...defaults(op.payload),
      })
  }
  return [...byId.values()] as T[]
}

/** Tem alteração deste registro esperando o servidor? */
export function hasPending(table: string, id: string) {
  return pendingFor(table, id).length > 0
}

/**
 * A pessoa viu este registro fora da tela dele (na lixeira). É a versão em que a próxima alteração se
 * baseia, no lugar de uma mais antiga guardada aqui.
 */
export function rememberSeen(table: string, row: Row & { id: string }) {
  const key = rowKey(table, row.id)
  shadows.set(key, { ...shadows.get(key), ...row })
}

type Outcome = { row: unknown } | { conflict: NonNullable<OutboxRow['conflict']> }

async function execute(op: OutboxRow): Promise<Outcome> {
  const db = getSupabase() as unknown as LooseClient
  if (op.kind === 'rpc') {
    const result = await db.rpc(op.table, op.payload)
    if (result.error) throw failure(result)
    return { row: result.data }
  }

  const fetchRow = async () => {
    const result = await db.from(op.table).select('*').eq('id', op.row_id)
    if (result.error) throw failure(result)
    return (result.data as Row[] | null)?.[0] ?? null
  }

  if (op.kind === 'insert') {
    const result = await db.from(op.table).insert(op.payload).select()
    if (result.error) {
      // Já entrou numa tentativa anterior (a resposta é que se perdeu): não duplica.
      if (result.error.code === '23505') {
        const existing = await fetchRow()
        if (existing) return { row: existing }
      }
      throw failure(result)
    }
    return { row: (result.data as Row[] | null)?.[0] ?? null }
  }

  let query = db.from(op.table).update(op.payload).eq('id', op.row_id)
  if (op.base_updated_at) query = query.eq('updated_at', op.base_updated_at)
  const result = await query.select()
  if (result.error) throw failure(result)
  const updated = (result.data as Row[] | null)?.[0]
  if (updated) return { row: updated }

  // Nada atualizado: o registro mudou em outro aparelho depois da base (ou não existe mais).
  const server = await fetchRow()
  if (!server) throw new SyncError({ message: 'Este item não existe mais.' }, false)
  const { apply, conflicts } = mergeFields(op.payload, op.base ?? {}, server)
  let current = server
  if (Object.keys(apply).length) {
    const merged = await db
      .from(op.table)
      .update(apply)
      .eq('id', op.row_id)
      .eq('updated_at', String(server.updated_at))
      .select()
    if (merged.error) {
      // Juntar só parte dos campos quebrou uma regra do banco (ex.: status e data de conclusão
      // andam juntos): a escolha passa a valer para todos os campos que mudaram dos dois lados.
      if (merged.error.code === '23514' && conflicts.length) {
        const fields = Object.keys(op.payload)
          .filter((field) => !same(server[field], op.payload[field]))
          .map((field) => ({ field, mine: op.payload[field], theirs: server[field] }))
        return { conflict: { fields, server } }
      }
      throw failure(merged)
    }
    const row = (merged.data as Row[] | null)?.[0]
    // Mudou de novo no meio do caminho: tenta outra vez em seguida.
    if (!row) throw new SyncError({ message: 'O item mudou enquanto sincronizava.' }, true)
    current = row
  }
  if (conflicts.length) return { conflict: { fields: conflicts, server: current } }
  return { row: current }
}

export function flush() {
  void run()
}

async function run() {
  if (running) {
    rerun = true
    return
  }
  running = true
  clearTimeout(retryTimer)
  try {
    await load()
    do {
      rerun = false
      await drain()
    } while (rerun)
  } finally {
    running = false
    inflight = null
    emit()
  }
}

async function drain() {
  for (;;) {
    const queue = mine()
    const blocked = new Set(
      queue.filter((op) => op.status === 'conflict').map((op) => rowKey(op.table, op.row_id)),
    )
    const op = queue.find((o) => o.status === 'pending' && !blocked.has(rowKey(o.table, o.row_id)))
    if (!op) break
    if (isOffline()) {
      releaseWaiters()
      return
    }
    inflight = op.id
    emit()
    if (op.attempts === 0) {
      // Fica gravado antes de sair: o app pode ser fechado com o envio no meio do caminho.
      op.attempts = 1
      save(op)
      await persisting
    } else op.attempts += 1
    let outcome: Outcome
    try {
      outcome = await execute(op)
    } catch (caught) {
      inflight = null
      const error = asSyncError(caught)
      if (error.retryable) {
        save(op)
        releaseWaiters()
        scheduleRetry()
        return
      }
      // Recusado pelo servidor: sai da fila e a tela volta ao que está no servidor.
      remove(op)
      replayed.add(op.table)
      if (waiters.has(op.id)) settle(op.id, { error })
      else hooks.onRejected?.(itemOf(op), error)
      emit()
      continue
    }
    inflight = null
    attempt = 0

    if ('conflict' in outcome) {
      const fields = outcome.conflict.fields.map((f) => f.field)
      op.status = 'conflict'
      op.conflict = outcome.conflict
      op.payload = Object.fromEntries(fields.map((field) => [field, op.payload[field]]))
      recordShadows(op.table, [outcome.conflict.server])
      replayed.add(op.table)
      save(op)
      settle(op.id, { row: localResult(op) })
      emit()
      continue
    }

    remove(op)
    if (op.kind !== 'rpc' && outcome.row && typeof outcome.row === 'object')
      recordShadows(op.table, [outcome.row as Row])
    lastSyncedAt = Date.now()
    if (!waiters.has(op.id)) replayed.add(op.table)
    settle(op.id, { row: op.kind === 'rpc' ? outcome.row : localResult(op) })
    emit()
  }
  const waiting = mine().some((op) => op.status === 'pending')
  if (replayed.size && !waiting) {
    const tables = replayed
    replayed = new Set()
    hooks.onReplay?.(tables)
  }
}

function scheduleRetry() {
  if (isOffline()) return
  const delay = Math.min(60_000, 1000 * 2 ** Math.min(attempt, 6))
  attempt += 1
  clearTimeout(retryTimer)
  retryTimer = setTimeout(flush, delay)
}

/**
 * Escolha num conflito (Estados 05). A versão descartada vai para o histórico (`activity`).
 */
export async function resolveConflict(opId: string, choice: 'mine' | 'theirs') {
  const op = ops.find((o) => o.id === opId && o.status === 'conflict')
  if (!op?.conflict) return
  const { fields, server } = op.conflict
  const pick = (side: 'mine' | 'theirs') => Object.fromEntries(fields.map((f) => [f.field, f[side]]))
  const kept = pick(choice)
  const discarded = pick(choice === 'mine' ? 'theirs' : 'mine')
  if (choice === 'mine') {
    op.status = 'pending'
    op.attempts = 0
    op.base = pick('theirs')
    op.base_updated_at = String(server.updated_at)
    op.conflict = null
    save(op)
  } else {
    remove(op)
    recordShadows(op.table, [server])
    replayed.add(op.table)
  }
  emit()
  const id = crypto.randomUUID()
  void queueInsert(
    'activity',
    {
      id,
      entity_type: op.table,
      entity_id: op.row_id,
      action: 'sync_conflict',
      data: { choice, kept, discarded },
    },
    op.label,
  ).catch(() => undefined)
}

/** Quem está usando o aparelho: a fila só envia o que é desta pessoa. */
export function setSyncUser(id: string | null) {
  if (id === userId) return
  userId = id
  emit()
  if (id) flush()
}

export function configureOutbox(next: typeof hooks) {
  hooks = next
}

/** Ao sair da conta: apaga as cópias do servidor guardadas no aparelho (a fila fica). */
export async function clearShadows() {
  shadows.clear()
  persist((db) => db.shadows.clear())
  await persisting
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    attempt = 0
    flush()
  })
  window.addEventListener('offline', emit)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') flush()
  })
}

/** Só para testes: zera o estado do módulo. */
export function resetOutbox() {
  ops = []
  shadows.clear()
  waiters.clear()
  userId = null
  seq = 0
  loading = null
  running = false
  rerun = false
  inflight = null
  clearTimeout(retryTimer)
  attempt = 0
  lastSyncedAt = null
  replayed = new Set()
  persisting = Promise.resolve()
  hooks = {}
  emit()
}
