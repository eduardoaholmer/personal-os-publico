import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type CalendarEvent } from './types'

export const eventsKey = ['events'] as const

/** O calendário também volta semanas: guarda os eventos que terminaram há até 90 dias. */
const PAST_DAYS = 90

export async function fetchEvents(): Promise<CalendarEvent[]> {
  const supabase = getSupabase()
  const since = new Date(Date.now() - PAST_DAYS * 86_400_000).toISOString()
  const base = () => supabase.from('events').select('*').is('deleted_at', null)
  const results = await Promise.all([
    base().gte('ends_at', since),
    base().gte('ends_on', since.slice(0, 10)),
    // Uma série antiga pode acontecer hoje.
    base().not('recurrence', 'is', null),
  ])
  const byId = new Map<string, CalendarEvent>()
  for (const result of results) {
    if (result.error) throw result.error
    for (const event of result.data ?? []) byId.set(event.id, event)
  }
  return overlay('events', [...byId.values()], (payload) => newEventRow(payload as NewEvent))
}

export type EventFields = Pick<
  CalendarEvent,
  | 'title'
  | 'workspace_id'
  | 'all_day'
  | 'starts_at'
  | 'ends_at'
  | 'starts_on'
  | 'ends_on'
  | 'location'
  | 'notes'
  | 'remind_before'
  | 'remind_before_2'
  | 'recurrence'
  | 'recurrence_until'
  | 'course_id'
>

export type NewEvent = Pick<CalendarEvent, 'id' | 'workspace_id' | 'title' | 'all_day'> &
  Partial<Omit<EventFields, 'workspace_id' | 'title' | 'all_day'> & Pick<CalendarEvent, 'recurrence_skip'>>

/** O evento completo como o banco o criaria. Serve à tela otimista. */
export function newEventRow(event: NewEvent): CalendarEvent {
  const now = new Date().toISOString()
  return {
    user_id: '',
    starts_at: null,
    ends_at: null,
    starts_on: null,
    ends_on: null,
    location: '',
    notes: '',
    remind_before: null,
    remind_before_2: null,
    recurrence: null,
    recurrence_until: null,
    recurrence_skip: [],
    course_id: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...event,
  }
}

export async function insertEvent(event: NewEvent): Promise<CalendarEvent> {
  const row = await queueInsert('events', event)
  return { ...newEventRow(event), ...(row as Partial<CalendarEvent>) }
}

export type EventPatch = Partial<EventFields & Pick<CalendarEvent, 'deleted_at' | 'recurrence_skip'>>

export async function patchEvent(id: string, patch: EventPatch): Promise<CalendarEvent> {
  return (await queueUpdate('events', id, patch)) as CalendarEvent
}
