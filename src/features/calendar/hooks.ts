import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'

import { toast } from '@/components/ui'
import { preferencesOf, useProfile, useTimeZone } from '@/features/profile'
import { useMilestones, useProjects } from '@/features/projects'
import { useTasks } from '@/features/tasks'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, localDateKey, zonedToUtc } from '@/lib/dates'
import { useNow } from '@/lib/useNow'
import { useSaveState } from '@/lib/useSaveState'

import {
  type EventPatch,
  eventsKey,
  fetchEvents,
  insertEvent,
  type NewEvent,
  newEventRow,
  patchEvent,
} from './api'
import { type GoogleEventsResponse, type GoogleRange, useGoogleEvents, useGoogleStatus } from './google'
import { itemsForDay, type Sources } from './items'
import { type SeriesChange } from './series'
import { type CalendarEvent } from './types'

export function useEvents() {
  return useQuery({ queryKey: eventsKey, queryFn: fetchEvents })
}

/** Como nas tarefas: tela otimista, volta atrás se falhar e a ordem de envio é da fila (outbox). */
type UpdateVars = { id: string; patch: EventPatch }

export function useEventMutations() {
  const queryClient = useQueryClient()

  async function snapshot() {
    await queryClient.cancelQueries({ queryKey: eventsKey })
    return queryClient.getQueryData<CalendarEvent[]>(eventsKey)
  }
  function restore(previous: CalendarEvent[] | undefined) {
    if (previous) queryClient.setQueryData(eventsKey, previous)
  }
  function settle() {
    if (queryClient.isMutating({ mutationKey: ['events'] }) <= 1)
      void queryClient.invalidateQueries({ queryKey: eventsKey })
  }

  const create = useMutation({
    mutationKey: ['events', 'create'],
    mutationFn: (event: NewEvent) => insertEvent(event),
    onMutate: async (event) => {
      const previous = await snapshot()
      queryClient.setQueryData<CalendarEvent[]>(eventsKey, (list = []) => [...list, newEventRow(event)])
      return { previous }
    },
    onError: (_error, _event, context) => restore(context?.previous),
    onSettled: settle,
  })

  const update = useMutation({
    mutationKey: ['events', 'update'],
    mutationFn: ({ id, patch }: UpdateVars) => patchEvent(id, patch),
    onMutate: async ({ id, patch }) => {
      const previous = await snapshot()
      queryClient.setQueryData<CalendarEvent[]>(eventsKey, (list = []) =>
        list.map((event) => (event.id === id ? { ...event, ...patch } : event)),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => restore(context?.previous),
    onSettled: settle,
  })

  /** Apagar manda para a lixeira e oferece "Desfazer". */
  function remove(event: CalendarEvent) {
    update.mutate({ id: event.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Evento excluído',
      detail: event.title,
      actions: [
        { label: 'Desfazer', onClick: () => update.mutate({ id: event.id, patch: { deleted_at: null } }) },
      ],
    })
  }

  /** Aplica uma mudança de série: cria antes de encurtar, para nunca faltar um evento. */
  function applySeries(series: CalendarEvent, change: SeriesChange, message: string) {
    if (change.create) create.mutate(change.create)
    if (change.patch) update.mutate({ id: series.id, patch: change.patch })
    toast({
      message,
      detail: change.create?.title ?? series.title,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            if (change.undo) update.mutate({ id: series.id, patch: change.undo })
            if (change.create)
              update.mutate({ id: change.create.id, patch: { deleted_at: new Date().toISOString() } })
          },
        },
      ],
    })
  }

  return { create, update, remove, applySeries }
}

/** "Salvando…", "Salvo" ou erro, ao pé do cartão do evento. */
export const useEventSaveState = (id: string) => useSaveState<UpdateVars>('events', id)

export type GoogleFeed = {
  /** Já se sabe se há conexão. */
  known: boolean
  connected: boolean
  revoked: boolean
  /** Lendo o Google agora: conectado, token válido e "Todos os espaços". */
  enabled: boolean
  events: UseQueryResult<GoogleEventsResponse>
}

const NO_RANGE: GoogleRange = { from: '', to: '' }

/**
 * Tudo o que o calendário mostra, dos mesmos caches das outras telas: a mesma tarefa no
 * dashboard, na lista e aqui é o mesmo registro. Com `range`, lê também o Google; `also` é um
 * segundo intervalo, para quem precisa de dias longe dos que estão na tela.
 */
export function useCalendarSources(range?: GoogleRange, also?: GoogleRange) {
  const timeZone = useTimeZone()
  const profile = useProfile()
  const events = useEvents()
  const tasks = useTasks()
  const projects = useProjects()
  const milestones = useMilestones()
  const workspaces = useActiveWorkspaces()
  const { filter } = useWorkspaceFilter()
  const status = useGoogleStatus()
  const connected = status.data?.connected === true
  const revoked = connected && status.data?.status === 'revoked'
  const enabled = connected && !revoked && filter === 'all' && range !== undefined
  const googleEvents = useGoogleEvents(range ?? NO_RANGE, enabled)
  const more = useGoogleEvents(also ?? NO_RANGE, enabled && also !== undefined)
  const hidden = preferencesOf(profile.data).gcal_hidden_calendar_ids

  const sources = useMemo<Sources>(() => {
    const active = new Set(workspaces.active.map((w) => w.id))
    const hiddenIds = new Set(hidden ?? [])
    // O mesmo evento pode vir nos dois intervalos.
    const google = new Map(
      [...(googleEvents.data?.events ?? []), ...(also ? (more.data?.events ?? []) : [])]
        .filter((g) => !hiddenIds.has(g.calendarId))
        .map((g) => [`${g.calendarId}:${g.id}`, g]),
    )
    return {
      timeZone,
      events: events.data ?? [],
      tasks: tasks.data ?? [],
      projects: projects.data ?? [],
      milestones: milestones.data ?? [],
      google: enabled ? [...google.values()] : [],
      inScope: (id) => active.has(id) && (filter === 'all' || id === filter),
      showGoogle: filter === 'all',
    }
  }, [
    also,
    enabled,
    events.data,
    filter,
    googleEvents.data,
    hidden,
    milestones.data,
    more.data,
    projects.data,
    tasks.data,
    timeZone,
    workspaces.active,
  ])

  return {
    sources,
    isPending: events.isPending || tasks.isPending,
    isError: (events.isError && !events.data) || (tasks.isError && !tasks.data),
    refetch: () => {
      void events.refetch()
      void tasks.refetch()
    },
    google: {
      known: !status.isPending,
      connected,
      revoked,
      enabled,
      events: googleEvents,
    } satisfies GoogleFeed,
  }
}

/** Hoje e amanhã no fuso do perfil, com o Google dos dois dias. Usado pelo dashboard. */
export function useTodayAgenda() {
  const timeZone = useTimeZone()
  const now = useNow(30_000)
  const today = localDateKey(now, timeZone)
  const range = useMemo(
    () => ({
      from: zonedToUtc(today, '00:00', timeZone).toISOString(),
      to: zonedToUtc(addDays(today, 2), '00:00', timeZone).toISOString(),
    }),
    [today, timeZone],
  )
  const data = useCalendarSources(range)
  const day = useMemo(() => itemsForDay(today, data.sources), [today, data.sources])
  const tomorrow = useMemo(() => itemsForDay(addDays(today, 1), data.sources), [today, data.sources])
  return { ...data, timeZone, today, now, day, tomorrow }
}
