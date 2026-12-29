import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { toast } from '@/components/ui'

import {
  fetchWorkspaces,
  insertWorkspace,
  type NewWorkspace,
  patchWorkspace,
  trashWorkspace,
  type WorkspacePatch,
  workspacesKey,
} from './api'
import { colorOf } from './appearance'
import { useWorkspaceFilterStore } from './store'
import { type Workspace, type WorkspaceColor, type WorkspaceFilter } from './types'

/** Todos os espaços não excluídos (inclui arquivados), em ordem. */
export function useWorkspaces() {
  return useQuery({ queryKey: workspacesKey, queryFn: fetchWorkspaces })
}

/** Só os espaços em uso (não arquivados). */
export function useActiveWorkspaces() {
  const query = useWorkspaces()
  const active = useMemo(() => query.data?.filter((w) => !w.archived_at) ?? [], [query.data])
  return { ...query, active }
}

/**
 * Filtro global. Se o espaço escolhido foi arquivado ou excluído, volta a valer "Todos".
 */
export function useWorkspaceFilter(): {
  filter: WorkspaceFilter
  workspace: Workspace | undefined
  setFilter: (filter: WorkspaceFilter) => void
  /** Aplica o filtro a qualquer lista que tenha workspace_id. */
  matches: (workspaceId: string | null | undefined) => boolean
} {
  const stored = useWorkspaceFilterStore((s) => s.filter)
  const setFilter = useWorkspaceFilterStore((s) => s.setFilter)
  const { active } = useActiveWorkspaces()
  const workspace = stored === 'all' ? undefined : active.find((w) => w.id === stored)
  const filter = workspace ? workspace.id : 'all'
  return {
    filter,
    workspace,
    setFilter,
    matches: (workspaceId) => filter === 'all' || workspaceId === filter,
  }
}

export type Space = { id: string; name: string; dot: string; css: string; color: WorkspaceColor }

/** Os espaços prontos para pintar, e se um registro entra na tela de agora. */
export function useSpaces() {
  const { active } = useActiveWorkspaces()
  const { workspace, filter } = useWorkspaceFilter()
  const spaces = useMemo(
    () =>
      new Map(
        active.map((w): [string, Space] => {
          const { dot, css } = colorOf(w.color)
          return [w.id, { id: w.id, name: w.name, dot, css, color: w.color as WorkspaceColor }]
        }),
      ),
    [active],
  )
  const inScope = useCallback(
    (row: { workspace_id: string }) =>
      spaces.has(row.workspace_id) && (filter === 'all' || row.workspace_id === filter),
    [spaces, filter],
  )
  return {
    spaces,
    inScope,
    filtered: workspace,
    /** Onde nasce o que se escreve na tela: o espaço escolhido ou o primeiro. */
    home: workspace ?? active[0],
  }
}

function sortByPosition(list: Workspace[]) {
  return [...list].sort((a, b) => a.position - b.position)
}

/** Mutações otimistas: a tela muda na hora e volta atrás se o servidor recusar. */
export function useWorkspaceMutations() {
  const queryClient = useQueryClient()

  async function snapshot() {
    await queryClient.cancelQueries({ queryKey: workspacesKey })
    return queryClient.getQueryData<Workspace[]>(workspacesKey)
  }
  function restore(previous: Workspace[] | undefined) {
    if (previous) queryClient.setQueryData(workspacesKey, previous)
  }
  const settle = () => queryClient.invalidateQueries({ queryKey: workspacesKey })

  const create = useMutation({
    mutationFn: (workspace: NewWorkspace) => insertWorkspace(workspace),
    onMutate: async (workspace) => {
      const previous = await snapshot()
      const now = new Date().toISOString()
      const optimistic: Workspace = {
        ...workspace,
        user_id: '',
        archived_at: null,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      }
      queryClient.setQueryData<Workspace[]>(workspacesKey, (list = []) =>
        sortByPosition([...list, optimistic]),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => restore(context?.previous),
    onSettled: settle,
  })

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: WorkspacePatch }) => patchWorkspace(id, patch),
    onMutate: async ({ id, patch }) => {
      const previous = await snapshot()
      queryClient.setQueryData<Workspace[]>(workspacesKey, (list = []) =>
        sortByPosition(list.map((w) => (w.id === id ? { ...w, ...patch } : w))),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => restore(context?.previous),
    onSettled: settle,
  })

  const remove = useMutation({
    mutationFn: (id: string) => trashWorkspace(id),
    onMutate: async (id) => {
      const previous = await snapshot()
      queryClient.setQueryData<Workspace[]>(workspacesKey, (list = []) => list.filter((w) => w.id !== id))
      return { previous }
    },
    onError: (error, _vars, context) => {
      restore(context?.previous)
      const hint = (error as { hint?: string }).hint
      toast({
        message:
          hint === 'workspace_has_items'
            ? 'Esse espaço ainda tem itens dentro, como tarefas abertas, projetos, notas, ideias ou hábitos. Mova ou conclua antes de excluir, ou arquive o espaço.'
            : 'Não deu para excluir o espaço. Tente de novo.',
      })
    },
    onSettled: settle,
  })

  return { create, update, remove }
}

/** Posição para pôr um item no fim da lista. */
export function nextPosition(list: Workspace[]): number {
  return list.reduce((max, w) => Math.max(max, w.position), 0) + 1
}
