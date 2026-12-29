import { writeContent } from '@/features/projects'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { readZip, type ZipEntry, ZipError } from '@/lib/zip'

import { compare, type Keep, type Plan, writesOf } from './compare'
import { type BackupData, DATA_FILE, FORMAT, textOf, VERSION, withoutOwner } from './format'
import { isLocked, unlock } from './secret'
import { type Row, type Rows, type TableName, TABLES } from './tables'

export type OpenCopy = { name: string; data: BackupData; entries: Map<string, ZipEntry> }

/** O arquivo não serve, e a mensagem diz por quê. */
export class BadCopy extends Error {}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const needsPassword = isLocked

/** Lê o arquivo e confere que é mesmo uma cópia deste app antes de qualquer outra coisa. */
export async function openCopy(file: File, password?: string): Promise<OpenCopy> {
  const zip = password === undefined ? file : await unlock(file, password)
  let entries: Map<string, ZipEntry>
  let data: unknown
  try {
    entries = new Map((await readZip(zip)).map((entry) => [entry.path, entry]))
    data = JSON.parse((await entries.get(DATA_FILE)?.text()) ?? 'null')
  } catch (error) {
    if (error instanceof ZipError || error instanceof SyntaxError)
      throw new BadCopy('Este arquivo está danificado ou não é uma cópia do app.')
    throw error
  }
  if (!isRecord(data) || data.formato !== FORMAT || !isRecord(data.tabelas))
    throw new BadCopy('Este arquivo não é uma cópia do app.')
  if (typeof data.versao !== 'number' || data.versao > VERSION)
    throw new BadCopy('Esta cópia é de uma versão mais nova do app. Feche e abra o app para atualizar.')
  const tables: Rows = {}
  for (const { name } of TABLES) {
    const rows = data.tabelas[name]
    if (rows === undefined) continue
    if (!Array.isArray(rows) || !rows.every((row) => isRecord(row) && UUID.test(String(row.id))))
      throw new BadCopy('Este arquivo está danificado ou foi mudado por fora.')
    tables[name] = (rows as Row[]).map(withoutOwner)
  }
  return {
    name: file.name,
    data: {
      ...(data as BackupData),
      tabelas: tables,
      arquivos: isRecord(data.arquivos) ? (data.arquivos as Record<string, string>) : {},
    },
    entries,
  }
}

const readAll = async (name: TableName): Promise<Row[]> => {
  const rows = await fetchAll((from, to) => getSupabase().from(name).select('*').order('id').range(from, to))
  return (rows as Row[]).map(withoutOwner)
}

/**
 * O app como está agora, com a lixeira, no lado que a cópia traz (Finanças ou o resto). `lost` são os arquivos de projeto
 * que faltam no app e cujo conteúdo não veio na cópia: não há o que trazer.
 */
export async function compareWithApp({ data, entries }: OpenCopy): Promise<{ plan: Plan; lost: number }> {
  const app: Rows = {}
  const names = TABLES.map((table) => table.name).filter(
    (name) => name.startsWith('finance_') === (data.parte === 'financas'),
  )
  await Promise.all(names.map(async (name) => (app[name] = await readAll(name))))
  const plan = compare(data.tabelas, app)
  const files = plan.tables.find((table) => table.name === 'project_files')
  if (!files) return { plan, lost: 0 }
  const before = files.missing.length
  files.missing = files.missing.filter((row) => entries.has(data.arquivos[row.id] ?? ''))
  return { plan, lost: before - files.missing.length }
}

const BATCH = 500
const batches = <T>(rows: T[]): T[][] =>
  Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) => rows.slice(i * BATCH, (i + 1) * BATCH))

/** Grava o que falta. Se parar no meio, o que já voltou fica, e comparar de novo mostra só o resto. */
export async function bringBack(
  { data, entries }: OpenCopy,
  plan: Plan,
  keep: Keep,
  userId: string,
): Promise<void> {
  const writes = writesOf(plan, keep, new Date().toISOString())
  const known = new Set((plan.app.project_files ?? []).map((row) => row.id))
  const db = getSupabase()

  if (keep === 'file') {
    // A versão do app que sai fica no histórico, como num conflito de sincronização.
    const kept = plan.tables.flatMap(({ name, different }) =>
      different.map(({ app }) => ({
        entity_type: name,
        entity_id: app.id,
        action: 'restored_over',
        data: { discarded: app },
      })),
    )
    for (const rows of batches(kept)) {
      const { error } = await db.from('activity').insert(rows as never)
      if (error) throw error
    }
  }
  for (const { name, rows } of writes) {
    if (name === 'project_files')
      // Primeiro o conteúdo: a lista nunca mostra um arquivo que não abre.
      for (const row of rows) {
        const entry = known.has(row.id) ? undefined : entries.get(data.arquivos[row.id] ?? '')
        if (entry) await writeContent(userId, row.id, await entry.blob(), textOf(row, 'mime'))
      }
    for (const part of batches(rows)) {
      const { error } = await db.from(name).upsert(part as never, { onConflict: 'id', defaultToNull: false })
      if (error) throw error
    }
  }
}
