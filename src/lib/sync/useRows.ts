import { useMutation, useQueryClient } from '@tanstack/react-query'

type Row = { id: string; deleted_at: string | null }

/** Criar e mudar uma tabela com a tela otimista: volta atrás se o servidor recusar; quem ordena é a fila. */
export function useRows<T extends Row, New extends { id: string }, Patch extends Partial<T>>(options: {
  key: readonly [string]
  toRow: (input: New) => T
  insert: (input: New) => Promise<unknown>
  patch: (id: string, patch: Patch) => Promise<unknown>
}) {
  const { key, toRow, insert, patch } = options
  const queryClient = useQueryClient()

  async function apply(change: (list: T[]) => T[]) {
    await queryClient.cancelQueries({ queryKey: key })
    const previous = queryClient.getQueryData<T[]>(key)
    queryClient.setQueryData<T[]>(key, (list = []) => change(list))
    return { previous }
  }
  const undo = (context: { previous: T[] | undefined } | undefined) => {
    if (context?.previous) queryClient.setQueryData(key, context.previous)
  }
  const settle = () => {
    if (queryClient.isMutating({ mutationKey: key }) <= 1)
      void queryClient.invalidateQueries({ queryKey: key })
  }

  const create = useMutation({
    mutationKey: [...key, 'create'],
    mutationFn: insert,
    onMutate: (input: New) => apply((list) => [...list, toRow(input)]),
    onError: (_error, _input, context) => undo(context),
    onSettled: settle,
  })
  const update = useMutation({
    mutationKey: [...key, 'update'],
    mutationFn: (vars: { id: string; patch: Patch }) => patch(vars.id, vars.patch),
    onMutate: (vars) =>
      apply((list) => list.map((row) => (row.id === vars.id ? { ...row, ...vars.patch } : row))),
    onError: (_error, _vars, context) => undo(context),
    onSettled: settle,
  })
  return { create, update }
}
