import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toast } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { getSupabase } from '@/lib/supabase'

import { type CalendarLink } from './types'

type SourceType = 'task' | 'event'

export const linkKey = (type: SourceType, id: string) => ['calendar-links', type, id] as const

async function fetchLink(type: SourceType, id: string): Promise<CalendarLink | null> {
  const { data, error } = await getSupabase()
    .from('calendar_links')
    .select('*')
    .eq('source_type', type)
    .eq('source_id', id)
  if (error) throw error
  return data?.[0] ?? null
}

const SETTLED = new Set(['synced', 'error', 'gone'])

/** Enquanto a tarefa quer a agenda e o espelho não terminou, relê a cada 4 segundos. */
export function useCalendarLink(type: SourceType, id: string, watching: boolean) {
  return useQuery({
    queryKey: linkKey(type, id),
    queryFn: () => fetchLink(type, id),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return watching && (!status || !SETTLED.has(status)) ? 4000 : false
    },
  })
}

export function useRetryCalendarLink() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ type, id }: { type: SourceType; id: string }) => {
      const { error } = await getSupabase().rpc('retry_calendar_link', { p_type: type, p_id: id })
      if (error) throw error
    },
    onSettled: (_data, _error, { type, id }) =>
      void queryClient.invalidateQueries({ queryKey: linkKey(type, id) }),
    onError: () =>
      toast({ message: 'Não deu para tentar de novo', detail: 'Confira a conexão e tente outra vez.' }),
  })
}

/** Ao pôr ou tirar da agenda, o vínculo lido antes já não vale: esquece e volta a acompanhar o envio. */
export function useForgetCalendarLink() {
  const queryClient = useQueryClient()
  return (type: SourceType, id: string) => {
    void queryClient.cancelQueries({ queryKey: linkKey(type, id) })
    queryClient.setQueryData(linkKey(type, id), null)
  }
}

/** Mesma regra do banco (private.gcal_task_wanted), para a tela responder na hora. */
export function taskWantsCalendar(task: Task, tasksDefault: boolean): boolean {
  if (task.deleted_at || !task.due_at || !task.has_time) return false
  if (task.calendar === 'on') return true
  if (task.calendar === 'off') return false
  return tasksDefault
}

export function googleEventUrl(eventId: string, calendarId: string): string {
  return `https://www.google.com/calendar/event?eid=${btoa(`${eventId} ${calendarId}`).replace(/=+$/, '')}`
}
