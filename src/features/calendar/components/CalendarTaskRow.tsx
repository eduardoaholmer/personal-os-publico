import { type ReactNode, useId } from 'react'

import { Button } from '@/components/ui'
import { preferencesOf, useProfile } from '@/features/profile'
import { type Task, useTaskMutations } from '@/features/tasks'

import { useGoogleCalendars, useGoogleStatus } from '../google'
import {
  googleEventUrl,
  taskWantsCalendar,
  useCalendarLink,
  useForgetCalendarLink,
  useRetryCalendarLink,
} from '../links'

const linkClass =
  'inline-flex min-h-11 items-center rounded-[13px] px-3.5 text-[13px] font-semibold glass hover:bg-hover focus-visible:shadow-focus'

/** "Na agenda" no painel da tarefa: estado do espelho no Google e o que dá para fazer. */
export function CalendarTaskRow({ task }: { task: Task }) {
  const labelId = useId()
  const status = useGoogleStatus()
  const profile = useProfile()
  const connected = status.data?.connected === true && status.data.status === 'ok'
  const tasksDefault = preferencesOf(profile.data).gcal_tasks_default ?? false
  const wanted = taskWantsCalendar(task, tasksDefault)
  const link = useCalendarLink('task', task.id, connected && wanted)
  const calendars = useGoogleCalendars(connected)
  const { update } = useTaskMutations()
  const retry = useRetryCalendarLink()
  const forget = useForgetCalendarLink()

  if (!connected) return null

  const setCalendar = (value: 'on' | 'off') => {
    forget('task', task.id)
    update.mutate({ id: task.id, patch: { calendar: value } })
  }
  const current = link.data

  let text: ReactNode
  let actions: ReactNode = null
  if (!task.has_time || !task.due_at) {
    text = 'Defina um horário para pôr na agenda'
  } else if (!wanted) {
    text = 'Fora da agenda'
    actions = (
      <Button variant="glass" size="sm" onClick={() => setCalendar('on')}>
        Pôr na agenda
      </Button>
    )
  } else if (link.isPending) {
    text = 'Vendo se está na agenda…'
  } else if (link.isError && !current) {
    text = '! Não deu para ver se está na agenda'
    actions = (
      <Button variant="glass" size="sm" onClick={() => void link.refetch()}>
        Tentar de novo
      </Button>
    )
  } else if (current?.status === 'synced' && current.google_calendar_id && current.google_event_id) {
    const name = calendars.data?.find((c) => c.id === current.google_calendar_id)?.name ?? 'do Google'
    text = `✓ Na agenda ${name}`
    actions = (
      <>
        <a
          href={googleEventUrl(current.google_event_id, current.google_calendar_id)}
          target="_blank"
          rel="noreferrer"
          className={linkClass}
        >
          Abrir no Google
        </a>
        <Button variant="text" size="sm" onClick={() => setCalendar('off')}>
          Tirar da agenda
        </Button>
      </>
    )
  } else if (current?.status === 'error') {
    text = `! Não foi para a agenda: ${current.error ?? 'erro desconhecido'}`
    actions = (
      <Button variant="glass" size="sm" onClick={() => retry.mutate({ type: 'task', id: task.id })}>
        Tentar de novo
      </Button>
    )
  } else if (current?.status === 'gone') {
    text = 'Removido no Google'
    actions = (
      <Button variant="glass" size="sm" onClick={() => retry.mutate({ type: 'task', id: task.id })}>
        Pôr na agenda de novo
      </Button>
    )
  } else {
    text = 'Enviando para a agenda…'
  }

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <span id={labelId} className="eyebrow">
        Na agenda
      </span>
      <p className="m-0 text-ui" aria-live="polite">
        {text}
      </p>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
