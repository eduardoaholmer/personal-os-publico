import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toast } from '@/components/ui'

import { answerAccessRequest, fetchAccessRequest, fetchGrants, isOver, revokeGrant } from './api'

const grantsKey = ['assistant-grants'] as const

/** O pedido só vale agora: não fica guardado no aparelho nem volta a ser consultado sozinho. */
export const useAccessRequest = (id: string | null) =>
  useQuery({
    queryKey: ['assistant-request', id],
    queryFn: () => fetchAccessRequest(id ?? ''),
    enabled: id !== null,
    retry: (count, error) => !isOver(error) && count < 2,
    staleTime: Infinity,
    gcTime: 0,
    meta: { persist: false },
  })

export const useAnswerRequest = (id: string) =>
  useMutation({ mutationFn: (allow: boolean) => answerAccessRequest(id, allow) })

export const useGrants = () =>
  useQuery({ queryKey: grantsKey, queryFn: fetchGrants, staleTime: 0, meta: { persist: false } })

export function useDisconnect() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: revokeGrant,
    onSuccess: () => {
      toast({ message: 'Claude desconectado', detail: 'O que ele já criou continua aqui.' })
      return client.invalidateQueries({ queryKey: grantsKey })
    },
    onError: () =>
      toast({ message: 'Não deu para desconectar', detail: 'Confira a conexão e tente de novo.' }),
  })
}
