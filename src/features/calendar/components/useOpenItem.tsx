import { type ReactNode, useState } from 'react'
import { useNavigate } from 'react-router'

import { useGoogleCalendars } from '../google'
import { type DayChip, type TimedItem } from '../items'
import { eventPath } from '../series'
import { type GoogleEvent } from '../types'
import { GoogleEventDetails } from './GoogleEventDetails'

/** Abre cada item onde ele se edita. O do Google abre num painel, que vem pronto para a tela. */
export function useOpenItem({
  today,
  timeZone,
  googleEnabled,
}: {
  today: string
  timeZone: string
  googleEnabled: boolean
}): { open: (item: TimedItem | DayChip) => void; details: ReactNode } {
  const navigate = useNavigate()
  const calendars = useGoogleCalendars(googleEnabled)
  const [google, setGoogle] = useState<GoogleEvent | null>(null)

  function open(item: TimedItem | DayChip) {
    if (item.kind === 'task') void navigate(`/tarefas?tarefa=${item.task.id}`)
    else if (item.kind === 'event') void navigate(eventPath(item.event, item.occurrence))
    else if (item.kind === 'google') setGoogle(item.google)
    else void navigate(`/projetos/${item.milestone.project_id}`)
  }
  const details = (
    <GoogleEventDetails
      event={google}
      calendars={calendars.data ?? []}
      today={today}
      timeZone={timeZone}
      onClose={() => setGoogle(null)}
    />
  )
  return { open, details }
}
