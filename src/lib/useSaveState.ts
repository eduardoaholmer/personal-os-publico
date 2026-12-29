import { type Mutation, useIsMutating, useMutationState } from '@tanstack/react-query'

type Vars = { id: string }

/**
 * Como vai a gravação de um registro: "Salvando…", "Salvo" ou erro. Só a mutação mais recente conta:
 * depois de uma nova tentativa que deu certo, o erro some.
 */
export function useSaveState<V extends Vars>(entity: 'tasks' | 'events' | 'milestones', id: string) {
  const predicate = (mutation: Mutation<unknown, Error, unknown, unknown>) =>
    mutation.options.mutationKey?.[0] === entity && (mutation.state.variables as Vars | undefined)?.id === id
  const pending = useIsMutating({ predicate })
  const latest = useMutationState({
    filters: { predicate },
    select: (m) => ({
      status: m.state.status,
      at: m.state.submittedAt,
      variables: m.state.variables as V,
    }),
  }).reduce<{ status: string; at: number; variables: V } | undefined>(
    (last, item) => (!last || item.at >= last.at ? item : last),
    undefined,
  )
  return { saving: pending > 0, lastFailed: latest?.status === 'error' ? latest.variables : undefined }
}
