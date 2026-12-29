import { readContent } from '@/features/projects'
import { writeZip } from '@/lib/zip'

import { type BackupStatus, fetchStatus, fetchTable } from './api'
import { textOf } from './format'
import { type Contents, copyName, packFinance, packMain } from './pack'
import { lock } from './secret'
import { type Bolt, BOLTS, type Rows, tablesOf } from './tables'

export type CopyOptions = {
  userId: string
  timeZone: string
  files: boolean
  finance: boolean
  /** Vazia: sem senha. Só vale para o arquivo de Finanças. */
  password: string
}
export type ReadyFile = { name: string; blob: Blob }
export type Progress = { bolt: Bolt; done: number; detail?: string }

/** Junta tudo, um módulo por vez. `onProgress` pode interromper, jogando um erro. */
export async function makeCopy(
  { userId, timeZone, files, finance, password }: CopyOptions,
  onProgress: (progress: Progress) => void,
): Promise<{ ready: ReadyFile[]; status: BackupStatus; missing: string[] }> {
  // O relógio vem antes da leitura: o que mudar no meio conta como fora da cópia.
  const status = await fetchStatus({})
  const rows: Rows = {}
  const contents: Contents = new Map()
  const missing: string[] = []

  for (const [done, bolt] of BOLTS.entries()) {
    onProgress({ bolt, done })
    if (bolt === 'finance' && !finance) continue
    const tables = bolt === 'tasks' ? [...tablesOf('spaces'), ...tablesOf(bolt)] : tablesOf(bolt)
    await Promise.all(tables.map(async (name) => (rows[name] = await fetchTable(name))))
    if (bolt !== 'files' || !files) continue
    const list = rows.project_files ?? []
    for (const [n, row] of list.entries()) {
      onProgress({ bolt, done, detail: `${n + 1} de ${list.length}` })
      const content = await readContent(userId, row.id)
      if (content) contents.set(row.id, content)
      else missing.push(textOf(row, 'name'))
    }
  }
  onProgress({ bolt: 'files', done: BOLTS.length })
  // Se a sessão caiu no meio, as leituras viriam vazias sem erro. Esta não.
  await fetchStatus({})

  const now = status.now
  // Quem não tem nada em Finanças não baixa um arquivo vazio.
  const money = !finance ? 'out' : status.modules.finance?.total ? 'apart' : 'none'
  const source = { rows, contents, missing, withFiles: files, finance: money, now, timeZone } as const
  const ready: ReadyFile[] = [
    { name: copyName('geral', now, timeZone), blob: await writeZip(packMain(source)) },
  ]
  if (money === 'apart') {
    const zip = await writeZip(packFinance(source))
    ready.push({
      name: copyName('financas', now, timeZone, Boolean(password)),
      blob: password ? await lock(zip, password) : zip,
    })
  }
  return { ready, status, missing }
}
