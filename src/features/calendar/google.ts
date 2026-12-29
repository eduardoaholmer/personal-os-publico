import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { toast } from '@/components/ui'
import { goTo } from '@/lib/browser'
import { getSupabase } from '@/lib/supabase'

import { type GoogleCalendar, type GoogleEvent, type GoogleStatus } from './types'

export const googleStatusKey = ['google-status'] as const

export async function fetchGoogleStatus(): Promise<GoogleStatus> {
  const { data, error } = await getSupabase().rpc('google_calendar_status')
  if (error) throw error
  return data as unknown as GoogleStatus
}

export function useGoogleStatus() {
  return useQuery({ queryKey: googleStatusKey, queryFn: fetchGoogleStatus, staleTime: 60_000 })
}

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>(name, { body })
  if (error) throw error
  return data as T
}

export function useGoogleConnection() {
  const queryClient = useQueryClient()

  const connect = useMutation({
    mutationFn: async () => {
      const data = await invoke<{ url?: string }>('google-oauth/start', {
        returnTo: `${window.location.origin}/preferencias`,
      })
      if (!data?.url) throw new Error('sem endereço do Google')
      return data.url
    },
    onSuccess: (url) => goTo(url),
    onError: () =>
      toast({
        message: 'Não deu para abrir o Google',
        detail: 'Confira a conexão e tente de novo.',
      }),
  })

  const disconnect = useMutation({
    mutationFn: () => invoke<{ ok: boolean }>('google-oauth/disconnect', {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: googleStatusKey })
      toast({
        message: 'Google Agenda desconectado',
        detail: 'Os eventos já criados continuam na sua agenda.',
      })
    },
    onError: () =>
      toast({ message: 'Não deu para desconectar', detail: 'Confira a conexão e tente de novo.' }),
  })

  return { connect, disconnect }
}

export type GoogleProblem = 'reconnect' | 'desconectado' | 'falha'

export class GoogleReadError extends Error {
  readonly kind: GoogleProblem
  constructor(kind: GoogleProblem) {
    super(kind)
    this.name = 'GoogleReadError'
    this.kind = kind
  }
}

async function readGoogle<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T & { error?: GoogleProblem }>(
    'google-calendar',
    {
      body,
    },
  )
  if (error || !data) throw new GoogleReadError('falha')
  if (data.error) throw new GoogleReadError(data.error)
  return data
}

export const googleCalendarsKey = ['google-calendars'] as const

export function useGoogleCalendars(enabled: boolean) {
  return useQuery({
    queryKey: googleCalendarsKey,
    queryFn: async () =>
      (await readGoogle<{ calendars: GoogleCalendar[] }>({ action: 'calendars' })).calendars,
    enabled,
    staleTime: 5 * 60_000,
  })
}

export type GoogleRange = { from: string; to: string }
/** pulled: itens do app que o servidor olhou de novo porque mudaram no Google. */
export type GoogleEventsResponse = { events: GoogleEvent[]; partial?: boolean; pulled?: number }

/** Eventos do Google no intervalo. Token recusado atualiza o estado da conexão. */
export function useGoogleEvents(range: GoogleRange, enabled: boolean) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['google-events', range.from, range.to],
    queryFn: async () => {
      const response = await readGoogle<GoogleEventsResponse>({ action: 'events', ...range })
      if (response.pulled)
        for (const queryKey of [['events'], ['tasks'], ['calendar-links'], ['calendar-conflicts']])
          void queryClient.invalidateQueries({ queryKey })
      return response
    },
    enabled,
    staleTime: 5 * 60_000,
  })
  const reconnect = query.error instanceof GoogleReadError && query.error.kind === 'reconnect'
  useEffect(() => {
    if (reconnect) void queryClient.invalidateQueries({ queryKey: googleStatusKey })
  }, [queryClient, reconnect])
  return query
}
