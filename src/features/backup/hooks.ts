import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { useAuth } from '@/features/auth'
import {
  type BackupMemory,
  preferencesOf,
  useProfile,
  useTimeZone,
  useUpdateProfile,
} from '@/features/profile'
import { localDateKey } from '@/lib/dates'
import { useNow } from '@/lib/useNow'

import { type BackupStatus, fetchStatus } from './api'
import { startCopy, useCopyStore } from './store'
import { type Bolt, BOLTS } from './tables'

/** O que a pessoa quer levar. Até ela dizer o contrário, tudo. */
export const wants = (memory: BackupMemory) => ({
  files: memory.files !== false,
  finance: memory.finance !== false,
})

export function useBackup() {
  const auth = useAuth()
  const userId = auth.status === 'signed-in' ? auth.session.user.id : ''
  const profile = useProfile()
  const update = useUpdateProfile()
  const timeZone = useTimeZone()
  const now = useNow()
  const memory = preferencesOf(profile.data).backup ?? {}
  const { files, finance } = wants(memory)
  const copy = useCopyStore()
  const mine = copy.owner === userId
  const status = useQuery({
    queryKey: ['backup_status', memory.at, memory.finance_at, memory.files_at],
    queryFn: () => fetchStatus(memory),
    staleTime: 0,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
    // É uma conta do momento, e fala de Finanças: não fica no aparelho.
    meta: { persist: false },
  })
  const remember = (backup: BackupMemory) => update.mutate({ preferences: { backup } })
  return {
    memory,
    files,
    finance,
    status,
    timeZone,
    today: localDateKey(now, timeZone),
    running: mine ? copy.running : null,
    failed: mine && copy.failed,
    saved: mine ? copy.files : [],
    choose: (choice: Pick<BackupMemory, 'files' | 'finance'>) => remember({ ...memory, ...choice }),
    start: (password: string) =>
      void startCopy({ userId, timeZone, files, finance, password }, memory, remember),
  }
}

/** Quantos itens de cada módulo ficariam de fora se algo acontecesse agora. */
export function outside(
  status: BackupStatus,
  choice: { files: boolean; finance: boolean },
): Record<Bolt, number> {
  const count = (bolt: Bolt) =>
    choice[bolt as 'files' | 'finance'] === false ? 0 : (status.modules[bolt]?.changed ?? 0)
  return Object.fromEntries(BOLTS.map((bolt) => [bolt, count(bolt)])) as Record<Bolt, number>
}
