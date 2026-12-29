import { type PendingChange } from '@/lib/sync/outbox'
import { isSensitive } from '@/lib/sync/sensitive'

import { isTrashKind, KEEP_DAYS, keyOf } from './describe'
import { type TrashRow } from './types'

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** Junta o que o banco devolveu com o que este aparelho excluiu ou restaurou e ainda não enviou. */
export function withPending(rows: TrashRow[], changes: PendingChange[], finance: boolean): TrashRow[] {
  const dropped = new Set(
    changes
      .filter((change) => change.kind === 'rpc' && change.table === 'trash_delete')
      .flatMap((change) => (change.payload.p_items as { kind: string; id: string }[]).map(keyOf)),
  )
  const moved = new Map(
    changes
      .filter((change) => change.kind !== 'rpc' && 'deleted_at' in change.payload)
      .map((change) => [keyOf({ kind: change.table, id: change.id }), change]),
  )
  const kept = rows.filter((row) => {
    const change = moved.get(keyOf(row))
    return !dropped.has(keyOf(row)) && !(change && !change.row?.deleted_at)
  })
  const known = new Set(kept.map(keyOf))

  const fallen: TrashRow[] = []
  for (const [key, { table, id, row }] of moved) {
    if (known.has(key) || dropped.has(key) || !isTrashKind(table) || isSensitive(table) !== finance) continue
    const deletedAt = text(row?.deleted_at)
    if (!row || !deletedAt) continue
    // Nota em branco some sem passar pela lixeira, e subtarefa acompanha a tarefa.
    if (table === 'notes' && !text(row.title) && !text(row.content)) continue
    if (table === 'tasks' && row.parent_id && moved.get(`tasks:${String(row.parent_id)}`)?.row?.deleted_at)
      continue
    fallen.push({
      kind: table,
      id,
      workspace_id: text(row.workspace_id) || null,
      deleted_at: deletedAt,
      expires_at: new Date(Date.parse(deletedAt) + KEEP_DAYS * 86_400_000).toISOString(),
      item: row,
      extra: {},
    })
  }
  return [...kept, ...fallen]
}
