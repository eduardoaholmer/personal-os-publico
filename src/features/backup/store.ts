import { create } from 'zustand'

import { toast } from '@/components/ui'
import { type BackupMemory } from '@/features/profile'

import type { CopyOptions, Progress } from './copy'

export type SavedFile = { name: string; size: number; url: string }

type State = {
  /** De quem é a cópia: outra conta neste aparelho não vê os arquivos desta. */
  owner: string | null
  running: Progress | null
  failed: boolean
  files: SavedFile[]
}
const EMPTY: State = { owner: null, running: null, failed: false, files: [] }

/** A cópia segue mesmo com a pessoa em outra tela; por isso mora fora do componente. */
export const useCopyStore = create<State>()(() => EMPTY)

let run = 0
class Stopped extends Error {}

/** Para a cópia e solta os arquivos da memória (ao sair da conta). */
export function forgetCopy() {
  run += 1
  for (const file of useCopyStore.getState().files) URL.revokeObjectURL(file.url)
  useCopyStore.setState(EMPTY)
}

function download({ name, url }: SavedFile) {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
}

export async function startCopy(
  options: CopyOptions,
  memory: BackupMemory,
  /** Guarda no perfil quando foi a cópia. */
  remember: (memory: BackupMemory) => void,
) {
  if (useCopyStore.getState().running) return
  forgetCopy()
  const mine = run
  const { files: withFiles, finance } = options
  useCopyStore.setState({ owner: options.userId, running: { bolt: 'tasks', done: 0 } })
  try {
    // Só quem copia baixa esta parte do app.
    const { makeCopy } = await import('./copy')
    const { ready, status, missing } = await makeCopy(options, (running) => {
      if (mine !== run) throw new Stopped()
      useCopyStore.setState({ running })
    })
    if (mine !== run) return
    const files = ready.map(({ name, blob }) => ({ name, size: blob.size, url: URL.createObjectURL(blob) }))
    useCopyStore.setState({ running: null, files })
    for (const [n, file] of files.entries())
      // Dois downloads no mesmo instante: alguns navegadores só guardam o último.
      window.setTimeout(() => {
        if (mine === run) download(file)
      }, n * 900)
    remember({
      at: status.now,
      finance_at: finance ? status.now : memory.finance_at,
      files_at: withFiles ? status.now : memory.files_at,
      finance,
      files: withFiles,
    })
    toast({
      message: files.length > 1 ? 'Cópia baixada em dois arquivos' : 'Cópia baixada',
      detail: missing.length
        ? `${missing.length === 1 ? '1 arquivo não estava' : `${missing.length} arquivos não estavam`} mais no servidor`
        : undefined,
      tone: 'success',
    })
  } catch (error) {
    if (error instanceof Stopped || mine !== run) return
    useCopyStore.setState({ running: null, failed: true })
    toast({ message: 'Não deu para fazer a cópia', detail: 'Confira a conexão e tente de novo.' })
  }
}
