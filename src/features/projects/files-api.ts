import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { BUCKET, opensInTab, ORPHAN_DAYS, type ProjectFile, safeName } from './files'

export const filesKey = ['project_files'] as const

/** `note` é o aviso do que ficou de fora na mesma leva: continua à vista enquanto o resto sobe. */
export type NewFile = { id: string; projectId: string; file: File; note?: string }

type NewRow = Pick<ProjectFile, 'id' | 'project_id' | 'name' | 'mime' | 'size_bytes'>

export function fileRow(row: NewRow): ProjectFile {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now, ...row }
}

/** Os arquivos, com os que estão na lixeira: eles ainda ocupam espaço. O conteúdo só vem ao abrir. */
export async function fetchFiles(): Promise<ProjectFile[]> {
  const { data, error } = await getSupabase()
    .from('project_files')
    .select('*')
    .order('created_at')
    .order('id')
  if (error) throw error
  return overlay('project_files', data as ProjectFile[], (payload) => fileRow(payload as NewRow))
}

const bucket = () => getSupabase().storage.from(BUCKET)
/** A pasta é o dono, e o arquivo é o id: nome com acento não serve de endereço no Storage. */
const pathOf = (userId: string, id: string) => `${userId}/${id}`

/** Primeiro o conteúdo, depois o registro: assim a lista nunca mostra um arquivo que não existe. */
export async function sendFile(userId: string, { id, projectId, file }: NewFile): Promise<void> {
  const path = pathOf(userId, id)
  const mime = file.type || 'application/octet-stream'
  const { error } = await bucket().upload(path, file, { contentType: mime })
  if (error) throw error
  try {
    await queueInsert(
      'project_files',
      {
        id,
        project_id: projectId,
        name: safeName(file.name),
        mime: file.type.slice(0, 200),
        size_bytes: file.size,
      },
      file.name,
    )
  } catch (failure) {
    await bucket().remove([path])
    throw failure
  }
}

export const patchFile = (id: string, patch: Pick<ProjectFile, 'deleted_at'>) =>
  queueUpdate('project_files', id, patch)

/** Quanto tempo o endereço de um arquivo vale. */
export const LINK_SECONDS = 600

/** Um endereço só para quem está na conta, que vence sozinho. */
export async function linkToFile(userId: string, file: ProjectFile): Promise<string> {
  const { data, error } = await bucket().createSignedUrl(pathOf(userId, file.id), LINK_SECONDS)
  if (error) throw error
  if (opensInTab(file.mime)) return data.signedUrl
  // A opção `download` da biblioteca codifica o nome duas vezes, e o acento chega quebrado.
  const url = new URL(data.signedUrl)
  url.searchParams.set('download', file.name)
  return url.href
}

/** O Storage diz "não existe" com 400 ou 404, conforme o caminho do pedido. */
const isMissing = (error: { message: string; originalError?: unknown; status?: number }) => {
  const status = (error.originalError as { status?: number } | undefined)?.status ?? error.status
  return status === 400 || status === 404 || /not found/i.test(error.message)
}

/** O conteúdo de um arquivo, para a cópia de segurança. `null` se ele não está mais no servidor. */
export async function readContent(userId: string, id: string): Promise<Blob | null> {
  const { data, error } = await bucket().download(pathOf(userId, id))
  if (!error) return data
  if (isMissing(error)) return null
  throw error
}

/** Devolve o conteúdo ao servidor. Se ele já está lá, fica o que está. */
export async function writeContent(userId: string, id: string, content: Blob, mime: string): Promise<void> {
  const { error } = await bucket().upload(pathOf(userId, id), content, {
    contentType: mime || 'application/octet-stream',
  })
  if (error && !/exists/i.test(error.message)) throw error
}

const DAY = 86_400_000

/** Quantos registros se confirmam por vez, para o endereço do pedido não ficar comprido demais. */
const BATCH = 100
/** Quantos arquivos guardados se conferem de uma vez, a começar pelos mais antigos. */
const MOST = 1000

/** Apaga o conteúdo de arquivos que já saíram de vez da lixeira. */
export async function dropContent(userId: string, ids: string[]): Promise<void> {
  if (!ids.length) return
  const { error } = await bucket().remove(ids.map((id) => pathOf(userId, id)))
  if (error) throw error
}

/**
 * Devolve o espaço do que não é mais de ninguém: o conteúdo dos arquivos que já saíram da lixeira e o que
 * foi enviado mas ficou sem registro (o app fechou no meio). O que está na lixeira fica inteiro.
 */
export async function sweepFiles(userId: string): Promise<void> {
  const db = getSupabase()
  const limit = Date.now() - ORPHAN_DAYS * DAY
  const stored = await bucket().list(userId, {
    limit: MOST,
    sortBy: { column: 'created_at', order: 'asc' },
  })
  if (stored.error) throw stored.error
  const old = stored.data.filter((item) => Date.parse(item.created_at ?? '') < limit).map((item) => item.name)
  // Só é sobra o que o banco confirma que não tem registro, perguntando por cada um.
  const kept = new Set<string>()
  for (let i = 0; i < old.length; i += BATCH) {
    const known = await db
      .from('project_files')
      .select('id')
      .in('id', old.slice(i, i + BATCH))
    if (known.error) throw known.error
    for (const row of known.data) kept.add(row.id)
  }
  await dropContent(
    userId,
    old.filter((id) => !kept.has(id)),
  )
}
