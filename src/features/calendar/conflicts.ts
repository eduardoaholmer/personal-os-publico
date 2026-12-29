import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toast } from '@/components/ui'
import { localDateKey, localTime, shortDate } from '@/lib/dates'
import { describeRule } from '@/lib/recurrence'
import { getSupabase } from '@/lib/supabase'

import { eventsKey } from './api'
import { useGoogleStatus } from './google'
import { linkKey } from './links'

type SourceType = 'task' | 'event'
type Row = Record<string, unknown>

/** Como a função calendar-sync guarda a disputa (Conflict em _shared/reconcile.ts). */
type StoredConflict = { at: string; fields: Record<string, { app: Row; google: Row | null }> }

export type CalendarConflict = {
  type: SourceType
  id: string
  title: string
  at: string
  fields: Array<{ name: string; app: Row; google: Row | null }>
}

export const calendarConflictsKey = ['calendar-conflicts'] as const

async function fetchConflicts(): Promise<CalendarConflict[]> {
  const { data, error } = await getSupabase()
    .from('calendar_links')
    .select('source_type, source_id, mirror, conflict')
    .not('conflict', 'is', null)
  if (error) throw error
  return data.map((link) => {
    const conflict = link.conflict as unknown as StoredConflict
    const mirror = link.mirror as { app?: { title?: string } } | null
    return {
      type: link.source_type as SourceType,
      id: link.source_id,
      title: mirror?.app?.title ?? '',
      at: conflict.at,
      fields: Object.entries(conflict.fields).map(([name, sides]) => ({ name, ...sides })),
    }
  })
}

/** Itens em que o mesmo campo mudou no app e no Google e que esperam a escolha da pessoa. */
export function useCalendarConflicts(): CalendarConflict[] {
  const status = useGoogleStatus()
  const { data } = useQuery({
    queryKey: calendarConflictsKey,
    queryFn: fetchConflicts,
    enabled: status.data?.connected === true,
    staleTime: 60_000,
    // A busca no Google também roda sozinha no servidor, com o app parado.
    refetchInterval: 5 * 60_000,
  })
  return data ?? []
}

/** O servidor leva alguns segundos para gravar a escolha nos dois lados. */
const SETTLE_MS = 4000

export function useResolveCalendarConflict() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ type, id, choice }: { type: SourceType; id: string; choice: 'app' | 'google' }) => {
      const { error } = await getSupabase().rpc('resolve_calendar_conflict', {
        p_type: type,
        p_id: id,
        p_choice: choice,
      })
      if (error) throw error
    },
    onSuccess: (_data, { type, id }) => {
      queryClient.setQueryData<CalendarConflict[]>(calendarConflictsKey, (all = []) =>
        all.filter((c) => c.type !== type || c.id !== id),
      )
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: type === 'task' ? ['tasks'] : eventsKey })
        void queryClient.invalidateQueries({ queryKey: linkKey(type, id) })
      }, SETTLE_MS)
    },
    onError: () =>
      toast({ message: 'Não deu para guardar a escolha', detail: 'Confira a conexão e tente de novo.' }),
  })
}

const LABELS: Record<string, string> = {
  title: 'Título',
  when: 'Horário',
  location: 'Local',
  notes: 'Notas',
  repeat: 'Repetição',
}

export const conflictFieldLabel = (name: string) => LABELS[name] ?? name

const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** O valor de um lado em uma linha: "22 dez · 14:00–15:00", "Toda terça até 30 jun". */
export function conflictValue(name: string, row: Row | null, timeZone: string): string {
  if (!row) return name === 'title' ? 'Sem título' : 'Um formato que o app não tem'
  if (name === 'when') {
    const start = textOf(row.starts_at) || textOf(row.due_at)
    if (!start) {
      const [first, last] = [textOf(row.starts_on), textOf(row.ends_on)]
      return first === last ? `${shortDate(first)} · dia inteiro` : `${shortDate(first)} a ${shortDate(last)}`
    }
    const from = new Date(start)
    const end = textOf(row.ends_at)
    const time = localTime(from, timeZone) + (end ? `–${localTime(new Date(end), timeZone)}` : '')
    return `${shortDate(localDateKey(from, timeZone))} · ${time}`
  }
  if (name === 'repeat') {
    const until = textOf(row.recurrence_until)
    return describeRule(textOf(row.recurrence) || null) + (until ? ` até ${shortDate(until)}` : '')
  }
  const value = textOf(row[name]).replace(/\s+/g, ' ')
  if (!value) return 'Vazio'
  return value.length > 140 ? `${value.slice(0, 139)}…` : value
}
