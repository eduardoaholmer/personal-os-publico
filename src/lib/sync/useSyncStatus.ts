import { useSyncExternalStore } from 'react'

import { getOutboxSnapshot, hasPending, subscribeOutbox } from './outbox'
import { useOnline } from './useOnline'

export type SyncState = {
  status: 'synced' | 'syncing' | 'offline'
  pending: number
  lastSyncedAt: number | null
}

export function useOutbox() {
  return useSyncExternalStore(subscribeOutbox, getOutboxSnapshot, getOutboxSnapshot)
}

/**
 * Estado real da sincronização: conexão do navegador e itens na fila do aparelho.
 * Conflitos esperando escolha não contam como "sincronizando": aparecem na própria janela.
 */
export function useSyncStatus(): SyncState {
  const online = useOnline()
  const { items, lastSyncedAt } = useOutbox()
  const pending = items.filter((item) => item.status === 'pending').length
  if (!online) return { status: 'offline', pending: items.length, lastSyncedAt }
  if (pending > 0) return { status: 'syncing', pending, lastSyncedAt }
  return { status: 'synced', pending: 0, lastSyncedAt }
}

/** Este registro tem alteração guardada só no aparelho? ("Salvo no aparelho") */
export function usePendingSync(table: string, id: string | undefined) {
  return useSyncExternalStore(
    subscribeOutbox,
    () => (id ? hasPending(table, id) : false),
    () => false,
  )
}
