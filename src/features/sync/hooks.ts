import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { toast } from '@/components/ui'
import { configureOutbox } from '@/lib/sync/outbox'

import { itemMeta } from './labels'

/**
 * Liga a fila do aparelho à tela: quando alterações guardadas offline sobem, as telas buscam
 * de novo; quando o servidor recusa uma delas, avisa em linguagem simples.
 */
export function useSyncBridge() {
  const queryClient = useQueryClient()
  useEffect(() => {
    configureOutbox({
      onReplay: () => void queryClient.invalidateQueries(),
      onRejected: (item, error) =>
        toast({
          message: 'Uma alteração não foi salva',
          detail: `${item.label || itemMeta(item)} · ${error.hint || 'o servidor recusou. A tela voltou ao que está salvo.'}`,
        }),
    })
    return () => configureOutbox({})
  }, [queryClient])
}
