import { type ReactNode } from 'react'

import { Popover } from '@/components/ui'
import { localDateKey, localTime, relativeDayLong, shortDate } from '@/lib/dates'

import { type GoogleCalendar, type GoogleEvent } from '../types'
import { CardFoot, CardTitle, footAction } from './CardFoot'

function whenText(event: GoogleEvent, today: string, timeZone: string): string {
  if (event.allDay)
    return event.start === event.end
      ? `${relativeDayLong(event.start, today)}, dia inteiro`
      : `${shortDate(event.start)} a ${shortDate(event.end)}, dia inteiro`
  const start = new Date(event.start)
  const end = new Date(event.end)
  return `${relativeDayLong(localDateKey(start, timeZone), today)}, ${localTime(start, timeZone)} a ${localTime(end, timeZone)}`
}

type CardProps = {
  event: GoogleEvent
  calendars: GoogleCalendar[]
  today: string
  timeZone: string
  /** O aviso de que bate com outra coisa. */
  children?: ReactNode
}

/** Evento do Google só para ler: editar é no Google Agenda. */
export function GoogleCard({ event, calendars, today, timeZone, children }: CardProps) {
  const calendar = calendars.find((c) => c.id === event.calendarId)
  return (
    <div className="flex flex-col gap-3">
      <CardTitle>{event.title}</CardTitle>
      <div className="flex flex-col gap-1 text-[13.5px] text-fg-2">
        <p className="m-0">{whenText(event, today, timeZone)}</p>
        {event.location ? <p className="m-0 wrap-anywhere">{event.location}</p> : null}
        <p className="m-0">Agenda {calendar?.name ?? 'do Google'}</p>
      </div>
      {children}
      <CardFoot text="Este evento se muda no Google.">
        {event.htmlLink ? (
          <a href={event.htmlLink} target="_blank" rel="noreferrer" className={footAction}>
            Abrir no Google
          </a>
        ) : null}
      </CardFoot>
    </div>
  )
}

type Props = Omit<CardProps, 'event' | 'children'> & { event: GoogleEvent | null; onClose: () => void }

/** O mesmo cartão, sozinho: para as telas fora do Calendário. */
export function GoogleEventDetails({ event, onClose, ...props }: Props) {
  return (
    <Popover open={event !== null} onClose={onClose} title="Google Agenda" quiet>
      {event ? <GoogleCard event={event} {...props} /> : null}
    </Popover>
  )
}
