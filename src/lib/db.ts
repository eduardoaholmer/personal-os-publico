import Dexie, { type Table } from 'dexie'

import { isDemo } from './demo'

/**
 * Banco local (IndexedDB) do aparelho:
 * - outbox: alterações esperando o servidor, em ordem (seq);
 * - shadows: a última versão de cada registro vinda do servidor (base da mesclagem por campo);
 * - kv: o cache das telas principais (TanStack Query persistido).
 */
export type OutboxRow = {
  seq?: number
  id: string
  user_id: string
  kind: 'insert' | 'update' | 'rpc'
  table: string
  row_id: string
  payload: Record<string, unknown>
  base_updated_at: string | null
  base: Record<string, unknown> | null
  status: 'pending' | 'conflict'
  conflict: {
    fields: Array<{ field: string; mine: unknown; theirs: unknown }>
    server: Record<string, unknown>
  } | null
  attempts: number
  label: string
  created_at: string
}

export type ShadowRow = { key: string; updated_at: string; row: Record<string, unknown> }
export type KvRow = { key: string; value: string }

class LocalDb extends Dexie {
  outbox!: Table<OutboxRow, number>
  shadows!: Table<ShadowRow, string>
  kv!: Table<KvRow, string>

  constructor() {
    super('personal-os')
    this.version(1).stores({
      outbox: '++seq, id, user_id',
      shadows: 'key',
      kv: 'key',
    })
  }
}

/** null onde não há IndexedDB (testes, navegação privada antiga) e na demonstração: tudo fica só em memória. */
export const localDb: LocalDb | null = isDemo || typeof indexedDB === 'undefined' ? null : new LocalDb()
