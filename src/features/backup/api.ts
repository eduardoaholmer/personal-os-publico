import { type BackupMemory } from '@/features/profile'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'

import { withoutOwner } from './format'
import { type Bolt, type Row, type TableName } from './tables'

export type Counts = { total: number; changed: number }
export type BackupStatus = {
  /** O relógio do servidor: é ele que marca a cópia. */
  now: string
  files_bytes: number
  modules: Record<Bolt, Counts>
}

/** Quantos itens há e quantos mudaram desde a última cópia. */
export async function fetchStatus({ at, finance_at, files_at }: BackupMemory): Promise<BackupStatus> {
  const { data, error } = await getSupabase().rpc('backup_status', {
    p_since: at,
    p_finance_since: finance_at,
    p_files_since: files_at,
  })
  if (error) throw error
  return data as BackupStatus
}

/** Nestas, o excluído não passa pela lixeira do app, ou o conteúdo não iria junto: só vai o que está vivo. */
const ONLY_ALIVE: TableName[] = [
  'habit_logs',
  'food_entries',
  'food_groceries',
  'food_items',
  'food_meals',
  'project_files',
]
/** Marca do banco para o que já saiu da lixeira, mas ainda é citado por outro registro. */
const GONE = Date.parse('1970-01-02T00:00:00Z')

export async function fetchTable(name: TableName): Promise<Row[]> {
  const rows = await fetchAll((from, to) => getSupabase().from(name).select('*').order('id').range(from, to))
  return (rows as Row[])
    .filter(({ deleted_at: gone }) =>
      typeof gone === 'string' ? !ONLY_ALIVE.includes(name) && Date.parse(gone) > GONE : true,
    )
    .map(withoutOwner)
}
