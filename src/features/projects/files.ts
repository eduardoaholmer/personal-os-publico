import { sizeText } from '@/lib/size'
import { type Tables } from '@/lib/database.types'

export type ProjectFile = Tables<'project_files'>

export const BUCKET = 'project-files'
/** Os dois tetos do plano grátis do Supabase: por arquivo e de tudo o que a conta guarda. */
export const MAX_FILE = 50 * 1024 * 1024
export const QUOTA = 1_000_000_000
export const MAX_FILE_NAME = 200
/** Conteúdo sem registro há mais que isto é sobra, não um envio no meio do caminho. */
export const ORPHAN_DAYS = 7

export const usedBy = (files: Pick<ProjectFile, 'size_bytes'>[]): number =>
  files.reduce((sum, file) => sum + file.size_bytes, 0)

/** O tipo que vai no desenho da folha: "PDF", "XLSX". Sem extensão, nada. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1, dot + 5).toLocaleUpperCase('pt-BR') : ''
}

/** Um nome que cabe no banco, com a extensão inteira. */
export function safeName(name: string): string {
  const clean = Array.from(name.normalize('NFC'))
    .filter((char) => char >= ' ' && char !== '\u007f')
    .join('')
    .trim()
  if (!clean) return 'Arquivo'
  if (clean.length <= MAX_FILE_NAME) return clean
  const dot = clean.lastIndexOf('.')
  const end = dot > 0 && clean.length - dot <= 12 ? clean.slice(dot) : ''
  return clean.slice(0, MAX_FILE_NAME - end.length) + end
}

/** O navegador mostra estes sozinho. O resto é baixado, com o nome certo. */
export const opensInTab = (mime: string): boolean =>
  /^(application\/pdf|text\/plain|image\/(png|jpe?g|gif|webp|avif)|(audio|video)\/.+)$/.test(mime)

type Sized = { name: string; size: number }

/** O que dá para enviar e o que dizer do que ficou de fora. `trashed` é a parte de `used` na lixeira. */
export function sortUploads<F extends Sized>(
  files: F[],
  used: number,
  trashed = 0,
): { fit: F[]; refused: string | null; emptying: boolean } {
  const fit: F[] = []
  let total = used
  let refused: string | null = null
  let emptying = false
  for (const file of files) {
    if (file.size > MAX_FILE) refused = `${file.name} passa de 50 MB. Guarde o link dele`
    else if (file.size === 0) refused = `${file.name} está vazio`
    else if (total + file.size > QUOTA) {
      refused = `${file.name} não cabe: restam ${sizeText(Math.max(0, QUOTA - total))} de 1 GB`
      if (trashed) refused += `, e a lixeira ocupa ${sizeText(trashed)}`
      emptying ||= trashed > 0
    } else {
      total += file.size
      fit.push(file)
    }
  }
  return { fit, refused, emptying }
}
