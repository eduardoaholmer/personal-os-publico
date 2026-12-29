import { type Json } from '@/lib/database.types'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { queueRpc, queueUpdate, rememberSeen } from '@/lib/sync/outbox'

import { keyOf } from './describe'
import { type TrashRow } from './types'

export const trashKey = ['trash'] as const
/** Começa com `finance_`: não fica guardada neste aparelho. */
export const financeTrashKey = ['finance_trash'] as const

/** O banco corta o texto de uma nota neste tamanho. */
const NOTE_CUT = 600

export function fetchTrash(finance: boolean): Promise<TrashRow[]> {
  return fetchAll<TrashRow>((from, to) =>
    getSupabase()
      .rpc('trash_items', { p_finance: finance })
      .order('deleted_at')
      .order('id')
      .range(from, to)
      .then(({ data, error }) => ({ data: data as TrashRow[] | null, error })),
  )
}

/** O registro inteiro, quando dá para saber que está inteiro. */
export function wholeRow(row: TrashRow): (Record<string, unknown> & { id: string }) | null {
  const cut = row.kind === 'notes' && String(row.item.content ?? '').length >= NOTE_CUT
  return cut ? null : { user_id: '', ...row.item, id: row.id }
}

/** O banco é quem sabe a versão atual: é nela que a volta se baseia. */
export function restoreItem(row: TrashRow, title: string) {
  const { content, ...rest } = row.item
  rememberSeen(row.kind, {
    ...rest,
    ...(content !== undefined && wholeRow(row) ? { content } : {}),
    id: row.id,
    deleted_at: row.deleted_at,
  })
  return queueUpdate(row.kind, row.id, { deleted_at: null }, title)
}

/** Desfazer: volta para a lixeira com a mesma data, sem ganhar mais 30 dias. */
export const trashAgain = (row: TrashRow, title: string) =>
  queueUpdate(row.kind, row.id, { deleted_at: row.deleted_at }, title)

export const restoreSpace = (id: string) => queueUpdate('workspaces', id, { deleted_at: null }, 'Espaço')

/** Apaga de vez. O banco só mexe no que está mesmo na lixeira. */
export const dropItems = (rows: TrashRow[], label: string) =>
  queueRpc(
    'trash_delete',
    { p_items: rows.map(({ kind, id }) => ({ kind, id })) as Json },
    label,
    rows.map(keyOf).join(),
  )
