import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { useAuth } from '@/features/auth'
import { useOnline } from '@/lib/sync/useOnline'
import { useRows } from '@/lib/sync/useRows'

import { type ProjectFile, sortUploads, usedBy } from './files'
import {
  fetchFiles,
  fileRow,
  filesKey,
  LINK_SECONDS,
  linkToFile,
  type NewFile,
  patchFile,
  sendFile,
  sweepFiles,
} from './files-api'

const SENDING = ['project_files_sending'] as const

function useUserId() {
  const auth = useAuth()
  return auth.status === 'signed-in' ? auth.session.user.id : ''
}

/** Os arquivos de todos os projetos: o espaço de 1 GB é um só. */
export function useFiles() {
  return useQuery({ queryKey: filesKey, queryFn: fetchFiles, select: withoutTrash })
}
const withoutTrash = (list: ProjectFile[]) => list.filter((file) => !file.deleted_at)
const onlyTrash = (list: ProjectFile[]) => list.filter((file) => file.deleted_at)

/** Quanto do espaço está preso na lixeira. */
export const useTrashedBytes = () =>
  useQuery({ queryKey: filesKey, queryFn: fetchFiles, select: trashedBytes }).data ?? 0
const trashedBytes = (list: ProjectFile[]) => usedBy(onlyTrash(list))

/** Os que estão subindo agora, mesmo que a pessoa tenha trocado de tela. */
export const useSending = (projectId: string): NewFile[] =>
  useMutationState({
    filters: { mutationKey: SENDING, status: 'pending' },
    select: (mutation) => mutation.state.variables as NewFile,
  }).filter((sent) => sent.projectId === projectId)

export function useFileActions(projectId: string) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { update } = useRows<ProjectFile, ProjectFile, Pick<ProjectFile, 'deleted_at'>>({
    key: filesKey,
    toRow: (row) => row,
    insert: () => Promise.resolve(),
    patch: patchFile,
  })
  const send = useMutation({
    mutationKey: SENDING,
    // Um por vez, na ordem em que foram escolhidos.
    scope: { id: 'project-files' },
    mutationFn: (sent: NewFile) => sendFile(userId, sent),
    onSuccess: (_data, { id, projectId: project, file, note }) => {
      queryClient.setQueryData<ProjectFile[]>(filesKey, (list = []) => [
        ...list.filter((row) => row.id !== id),
        fileRow({ id, project_id: project, name: file.name, mime: file.type, size_bytes: file.size }),
      ])
      void queryClient.invalidateQueries({ queryKey: filesKey })
      if (note) toast({ message: note, detail: `${file.name} guardado`, duration: 9000 })
      else toast({ message: 'Arquivo guardado', detail: file.name, tone: 'success' })
    },
    onError: (_error, sent) =>
      toast({
        message: 'Não deu para enviar',
        detail: sent.file.name,
        action: { label: 'Tentar de novo', onClick: () => send.mutate({ ...sent, id: crypto.randomUUID() }) },
        duration: 12_000,
      }),
  })

  /** Envia o que cabe e diz o que ficou de fora. */
  function add(files: File[]) {
    if (!files.length) return
    if (!navigator.onLine) {
      toast({ message: 'Enviar um arquivo precisa de internet' })
      return
    }
    // O que está na lixeira ainda ocupa lugar, e só a pessoa decide se ele sai antes da hora.
    const stored = queryClient.getQueryData<ProjectFile[]>(filesKey) ?? []
    const { fit, refused, emptying } = sortUploads(files, usedBy(stored), usedBy(onlyTrash(stored)))
    if (refused)
      toast({
        message: refused,
        action: emptying ? { label: 'Abrir a lixeira', onClick: () => void navigate('/lixeira') } : undefined,
        duration: 9000,
      })
    for (const file of fit)
      send.mutate({ id: crypto.randomUUID(), projectId, file, note: refused ?? undefined })
  }

  function remove(file: ProjectFile) {
    update.mutate({ id: file.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Arquivo excluído',
      detail: file.name,
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: file.id, patch: { deleted_at: null } }),
      },
    })
  }

  return { add, remove }
}

/** O endereço do arquivo que está na frente, já pronto quando a pessoa toca em "Abrir". */
export function useFileLink(file: ProjectFile) {
  const userId = useUserId()
  const online = useOnline()
  const query = useQuery({
    queryKey: ['project_file_link', file.id],
    queryFn: () => linkToFile(userId, file),
    enabled: online && Boolean(userId),
    staleTime: (LINK_SECONDS - 120) * 1000,
    refetchInterval: (LINK_SECONDS - 120) * 1000,
    gcTime: (LINK_SECONDS - 60) * 1000,
    // O endereço abre o arquivo sem login até vencer: não fica guardado no aparelho.
    meta: { persist: false },
  })
  return {
    url: online ? query.data : undefined,
    online,
    failed: query.isError,
    retry: () => void query.refetch(),
  }
}

/** Uma vez por abertura do app, devolve o espaço do que já saiu da lixeira. Se falhar, fica para a próxima. */
export function useSweep() {
  const userId = useUserId()
  const online = useOnline()
  useQuery({
    queryKey: ['project_files_sweep', userId],
    queryFn: () => sweepFiles(userId).then(() => true),
    enabled: online && Boolean(userId),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    meta: { persist: false },
  })
}
