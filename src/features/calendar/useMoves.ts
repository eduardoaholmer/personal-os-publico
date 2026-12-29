import { toast } from '@/components/ui'
import { type Task, useTaskMutations } from '@/features/tasks'
import { clockText, spanText } from '@/lib/duration'

import { type EventPatch } from './api'
import { useEventMutations, useEvents } from './hooks'
import { eventMove, eventResize, taskMove, untimed } from './move'
import { changeSeries, fieldsFrom } from './series'
import { type CalendarEvent } from './types'
import { dayName } from './words'

/**
 * Mudar de horário, venha de arrastar, de esticar ou do cartão: grava, avisa e oferece "Desfazer".
 * Numa série, muda só aquele dia.
 */
export function useMoves(today: string, timeZone: string) {
  const tasks = useTaskMutations()
  const events = useEventMutations()
  const { data: saved } = useEvents()

  const place = (day: string, minutes: number) => `${dayName(day, today)}, ${clockText(minutes)}`

  function say(message: string, title: string, undo: () => void) {
    toast({ message, detail: title, actions: [{ label: 'Desfazer', onClick: undo }] })
  }

  function patchTask(task: Task, patch: Pick<Task, 'due_at' | 'has_time'>, message: string) {
    const { id, due_at, has_time } = task
    tasks.update.mutate({ id, patch })
    say(message, task.title, () => tasks.update.mutate({ id, patch: { due_at, has_time } }))
  }

  function moveTask(task: Task, day: string, minutes: number) {
    const patch = taskMove(day, minutes, timeZone)
    if (task.has_time && task.due_at && Date.parse(task.due_at) === Date.parse(patch.due_at ?? '')) return
    patchTask(task, patch, `Foi para ${place(day, minutes)}`)
  }

  const untimeTask = (task: Task, day: string) => patchTask(task, untimed(day), 'Ficou sem hora')

  /** `event` traz as datas da ocorrência; `occurrence` é o dia dela na série. */
  function patchEvent(event: CalendarEvent, occurrence: string, patch: EventPatch | null, message: string) {
    if (!patch) return
    const before = Object.fromEntries(
      Object.keys(patch).map((key) => [key, event[key as keyof CalendarEvent]]),
    ) as EventPatch
    const same = (key: 'starts_at' | 'ends_at') =>
      patch[key] === undefined || Date.parse(patch[key] ?? '') === Date.parse(event[key] ?? '')
    if (same('starts_at') && same('ends_at')) return
    if (event.recurrence) {
      const series = saved?.find((e) => e.id === event.id)
      if (!series) return
      const fields = { ...fieldsFrom(event), ...patch }
      events.applySeries(
        series,
        changeSeries(series, occurrence, 'this', fields, crypto.randomUUID(), timeZone),
        `Só este evento ${message}`,
      )
      return
    }
    events.update.mutate({ id: event.id, patch })
    say(message.charAt(0).toLocaleUpperCase('pt-BR') + message.slice(1), event.title, () =>
      events.update.mutate({ id: event.id, patch: before }),
    )
  }

  const moveEvent = (event: CalendarEvent, occurrence: string, day: string, minutes: number) =>
    patchEvent(event, occurrence, eventMove(event, day, minutes, timeZone), `foi para ${place(day, minutes)}`)

  function resizeEvent(event: CalendarEvent, occurrence: string, day: string, end: number) {
    const patch = eventResize(event, day, end, timeZone)
    const lasts = (Date.parse(patch?.ends_at ?? '') - Date.parse(event.starts_at ?? '')) / 60_000
    patchEvent(event, occurrence, patch, `agora dura ${spanText(Math.round(lasts))}`)
  }

  return { moveTask, untimeTask, moveEvent, resizeEvent }
}
