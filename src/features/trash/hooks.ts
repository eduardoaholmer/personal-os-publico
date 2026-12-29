import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'

import { toast } from '@/components/ui'
import { useAuth } from '@/features/auth'
import { useTimeZone } from '@/features/profile'
import { dropContent } from '@/features/projects'
import { localDateKey } from '@/lib/dates'
import { isSensitive } from '@/lib/sync/sensitive'
import { useOnline } from '@/lib/sync/useOnline'
import { useOutbox } from '@/lib/sync/useSyncStatus'
import { useNow } from '@/lib/useNow'

import {
  dropItems,
  fetchTrash,
  financeTrashKey,
  restoreItem,
  restoreSpace,
  trashAgain,
  trashKey,
  wholeRow,
} from './api'
import { describe, keyOf } from './describe'
import { withPending } from './pending'
import { type TrashItem, type TrashRow } from './types'

/** Excluir acontece em outras telas: ao abrir, a lista é buscada de novo. */
const fresh = { staleTime: 0, refetchOnMount: 'always' } as const

function usePart(finance: boolean, enabled = true) {
  const { changes } = useOutbox()
  const queryClient = useQueryClient()
  const key = finance ? financeTrashKey : trashKey
  const query = useQuery({ queryKey: key, queryFn: () => fetchTrash(finance), enabled, ...fresh })
  const rows = useMemo(
    () => query.data && withPending(query.data, changes, finance),
    [query.data, changes, finance],
  )
  // O que estava na fila subiu: agora quem responde é o banco.
  const waiting = changes.filter((change) => isSensitive(change.table) === finance).length
  const before = useRef(waiting)
  useEffect(() => {
    if (waiting < before.current) void queryClient.invalidateQueries({ queryKey: key })
    before.current = waiting
  }, [waiting, queryClient, key])
  return { rows, isPending: query.isPending, isError: query.isError && !query.data, refetch: query.refetch }
}

/** Tudo o que está na lixeira, do que some antes para o que acabou de cair. Finanças vêm à parte. */
export function useTrash() {
  const now = useNow()
  const timeZone = useTimeZone()
  const online = useOnline()
  const main = usePart(false)
  // Finanças não ficam no aparelho: sem internet, só dá para dizer que não estão aqui.
  const finance = usePart(true, online)
  const today = localDateKey(now, timeZone)
  const at = now.getTime()
  const [items, money] = useMemo(() => {
    const ready = (rows: TrashRow[] | undefined) =>
      (rows ?? [])
        .filter((row) => Date.parse(row.expires_at) > at)
        .map((row) => describe(row, at, { today, timeZone }))
        .sort((a, b) => b.age - a.age || a.title.localeCompare(b.title, 'pt-BR'))
    return [ready(main.rows), ready(finance.rows)]
  }, [main.rows, finance.rows, at, today, timeZone])
  return {
    items,
    money,
    isPending: main.isPending,
    isError: main.isError || finance.isError,
    refetch: () => {
      void main.refetch()
      void finance.refetch()
    },
  }
}

/** Só o número, para o menu da conta. */
export function useTrashCount(): number {
  return usePart(false).rows?.length ?? 0
}

type Row = { id: string; deleted_at: string | null }

export function useTrashActions() {
  const queryClient = useQueryClient()
  const online = useOnline()
  const auth = useAuth()
  const userId = auth.status === 'signed-in' ? auth.session.user.id : ''

  const listKey = (row: TrashRow) => (isSensitive(row.kind) ? financeTrashKey : trashKey)
  const takeOut = (rows: TrashRow[]) => {
    const gone = new Set(rows.map(keyOf))
    for (const key of [trashKey, financeTrashKey])
      queryClient.setQueryData<TrashRow[]>(key, (list) => list?.filter((row) => !gone.has(keyOf(row))))
  }
  const putBack = (row: TrashRow) =>
    queryClient.setQueryData<TrashRow[]>(listKey(row), (list = []) =>
      list.some((other) => keyOf(other) === keyOf(row)) ? list : [...list, row],
    )
  /** A tela do módulo já mostra o item, mesmo sem internet. */
  const inModule = (row: TrashRow, deletedAt: string | null) =>
    queryClient.setQueryData<Row[]>([row.kind], (list) => {
      if (!Array.isArray(list)) return list
      if (list.some((other) => other.id === row.id))
        return list.map((other) => (other.id === row.id ? { ...other, deleted_at: deletedAt } : other))
      const whole = deletedAt ? null : wholeRow(row)
      return whole ? [...list, { ...whole, deleted_at: null }] : list
    })
  const settle = (row: TrashRow) => {
    void queryClient.invalidateQueries({ queryKey: [row.kind] })
    void queryClient.invalidateQueries({ queryKey: listKey(row) })
  }
  function failed(row: TrashRow, message: string) {
    toast({ message, detail: 'Confira a conexão e tente de novo.' })
    settle(row)
  }

  /** Finanças não ficam guardadas no aparelho, nem a mudança delas. */
  function needsNet(row: TrashRow) {
    if (online || !isSensitive(row.kind)) return false
    toast({ message: 'Precisa de internet para mudar isto' })
    return true
  }

  function undoRestore({ row, title }: TrashItem) {
    putBack(row)
    inModule(row, row.deleted_at)
    trashAgain(row, title).then(
      () => settle(row),
      () => failed(row, 'Não deu para desfazer'),
    )
  }

  function restore(item: TrashItem) {
    const { row, title, place } = item
    if (needsNet(row)) return false
    takeOut([row])
    inModule(row, null)
    toast({
      message: `${title}: de volta em ${place}`,
      action: { label: 'Desfazer', onClick: () => undoRestore(item) },
    })
    const space = row.extra.space_gone && row.workspace_id ? restoreSpace(row.workspace_id) : null
    Promise.all([space, restoreItem(row, title)]).then(
      () => {
        if (space) void queryClient.invalidateQueries({ queryKey: ['workspaces'] })
        settle(row)
      },
      () => {
        putBack(row)
        inModule(row, row.deleted_at)
        failed(row, 'Não deu para restaurar')
      },
    )
    return true
  }

  /** Sem volta. Só leva o que a pessoa viu na tela. */
  function drop(items: TrashItem[], message: string) {
    const rows = items.map((item) => item.row)
    const [first] = items
    if (!first || rows.some(needsNet)) return false
    takeOut(rows)
    toast({ message })
    const money = rows.some((row) => isSensitive(row.kind))
    const label = items.length > 1 ? `${items.length} itens` : money ? '1 item' : first.title
    dropItems(rows, label).then(
      async () => {
        for (const key of [trashKey, financeTrashKey]) void queryClient.invalidateQueries({ queryKey: key })
        const files = rows.filter((row) => row.kind === 'project_files').map((row) => row.id)
        if (!files.length || !navigator.onLine) return
        // Se falhar, a limpeza das sobras apaga o conteúdo depois.
        await dropContent(userId, files).catch(() => undefined)
        void queryClient.invalidateQueries({ queryKey: ['project_files'] })
      },
      () => {
        rows.forEach(putBack)
        failed(first.row, 'Não deu para excluir')
      },
    )
    return true
  }

  return { restore, drop }
}

export type TrashActions = ReturnType<typeof useTrashActions>
