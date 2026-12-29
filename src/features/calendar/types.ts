import { type Tables } from '@/lib/database.types'

export type CalendarEvent = Tables<'events'>
export type CalendarLink = Tables<'calendar_links'>

/**
 * Evento do Google como a função google-calendar devolve (mesmo formato de SlimEvent em
 * supabase/functions/_shared/mapping.ts). Dia inteiro: start e end em YYYY-MM-DD, com o
 * fim inclusivo. Com hora: instantes ISO.
 */
export type GoogleEvent = {
  id: string
  calendarId: string
  title: string
  allDay: boolean
  start: string
  end: string
  location: string
  color: string
  htmlLink: string
}

export type GoogleCalendar = {
  id: string
  name: string
  color: string
  primary: boolean
  writable: boolean
}

export type GoogleStatus = {
  connected: boolean
  email: string | null
  status: 'ok' | 'revoked' | null
}
