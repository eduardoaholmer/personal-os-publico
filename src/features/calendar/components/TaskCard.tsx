import { useRef, useState } from 'react'

import { Button, IconCheck } from '@/components/ui'
import { dueDay, type Task, useTaskMutations } from '@/features/tasks'
import { localTime } from '@/lib/dates'
import { clockText } from '@/lib/duration'
import { useOnLeave } from '@/lib/useOnLeave'

import { paintOf, useBoard } from '../board'
import { minutesOf, validDay } from '../draft'
import { type Slot } from '../free'
import { taskMove } from '../move'
import { capital, dayName } from '../words'
import { Dot } from './blocks'
import { CardFoot, CardTitle, footAction } from './CardFoot'
import { When } from './EventCard'

type Props = {
  task: Task
  slots: Slot[]
  onMove: (day: string, minutes: number) => void
  onUntime: (day: string) => void
  onDetails: () => void
  onClose: () => void
}

/** A tarefa vista da agenda: quando é, onde cabe e concluir. O resto fica nos detalhes dela. */
export function TaskCard({ task, slots, onMove, onUntime, onDetails, onClose }: Props) {
  const { clock, timeZone, toggle } = useBoard()
  const day = dueDay(task, timeZone)
  const done = task.completed_at !== null
  const late = !done && day !== null && day < clock.today
  const timed = task.has_time && !late

  return (
    <div className="flex flex-col gap-3.5">
      <CardTitle>{task.title}</CardTitle>
      {timed && day ? (
        <WhenFields key={task.id} task={task} day={day} />
      ) : (
        <p className="m-0 -mt-2 text-[13.5px] text-fg-2">
          {day === null ? (
            'Sem data'
          ) : late ? (
            <>
              <span className="font-semibold text-danger-soft">! Atrasada</span>, era para{' '}
              {dayName(day, clock.today)}
            </>
          ) : (
            `Prazo ${dayName(day, clock.today)}, sem hora`
          )}
        </p>
      )}
      {!timed && !done ? (
        <div className="flex flex-col gap-2.5 border-t border-divider pt-3.5">
          <h3 id="cabe-em" className="m-0 font-display text-[14.5px] font-semibold">
            Cabe em
          </h3>
          {slots.length ? (
            <div role="group" aria-labelledby="cabe-em" className="flex flex-wrap gap-2">
              {slots.map((slot) => (
                <button
                  key={`${slot.day}-${slot.start}`}
                  type="button"
                  onClick={() => onMove(slot.day, slot.start)}
                  className="min-h-11 cursor-pointer rounded-full border border-line bg-fill px-[15px] text-[13.5px] font-medium text-fg-1 hover:bg-fill-active focus-visible:shadow-focus"
                >
                  {capital(dayName(slot.day, clock.today))}, {clockText(slot.start)}
                </button>
              ))}
            </div>
          ) : (
            <p className="m-0 text-[13.5px] text-fg-2">Nenhuma meia hora livre nas próximas duas semanas.</p>
          )}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="glass"
          onClick={() => {
            onClose()
            toggle(task, !done)
          }}
        >
          <IconCheck size={16} />
          {done ? 'Reabrir' : 'Concluir'}
        </Button>
        {timed && day && !done ? (
          <Button variant="text" className="px-2.5! text-fg-2!" onClick={() => onUntime(day)}>
            Tirar o horário
          </Button>
        ) : null}
      </div>
      <CardFoot text="É a mesma tarefa da lista.">
        <button type="button" onClick={onDetails} className={footAction}>
          Ver detalhes
        </button>
      </CardFoot>
    </div>
  )
}

/** Mudar o dia ou a hora aqui guarda sozinho, depois de uma pausa: quem digita passa por horas que não quer. */
function WhenFields({ task, day }: { task: Task; day: string }) {
  const { timeZone } = useBoard()
  const { update } = useTaskMutations()
  const saved = { day, time: task.due_at ? localTime(new Date(task.due_at), timeZone) : '' }
  const [when, setWhen] = useState(saved)
  const latest = useRef(when)
  const timer = useRef(0)

  function flush() {
    window.clearTimeout(timer.current)
    const next = latest.current
    if (!validDay(next.day) || !next.time || (next.day === saved.day && next.time === saved.time)) return
    update.mutate({ id: task.id, patch: taskMove(next.day, minutesOf(next.time), timeZone) })
  }
  useOnLeave(flush)

  function change(patch: Partial<typeof when>) {
    latest.current = { ...when, ...patch }
    setWhen(latest.current)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 700)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1.4fr)_1fr] gap-2" onBlur={flush}>
      <When label="Dia" type="date" value={when.day} onChange={(e) => change({ day: e.target.value })} />
      <When label="Hora" type="time" value={when.time} onChange={(e) => change({ time: e.target.value })} />
    </div>
  )
}

type FitProps = {
  tasks: Task[]
  /** O horário do evento que se está criando. */
  at: { day: string; minutes: number }
  onFit: (task: Task) => void
}

/** Em vez de criar um evento, dar este horário a uma tarefa que está esperando. */
export function FitTasks({ tasks, at, onFit }: FitProps) {
  const { clock, timeZone, paint } = useBoard()
  if (tasks.length === 0) return null
  return (
    <section aria-labelledby="ou-encaixe" className="flex flex-col gap-1 border-t border-divider pt-3.5">
      <h3 id="ou-encaixe" className="m-0 font-display text-[14.5px] font-semibold">
        Ou encaixe uma tarefa às {clockText(at.minutes)}
      </h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {tasks.map((task) => {
          const day = dueDay(task, timeZone)
          const late = day !== null && day < clock.today
          return (
            <li key={task.id}>
              <button
                type="button"
                onClick={() => onFit(task)}
                className="-mx-2 flex min-h-[46px] w-[calc(100%+16px)] cursor-pointer items-center gap-[11px] rounded-xl border-0 bg-transparent px-2 text-left text-[14.5px] font-medium text-fg-1 hover:bg-hover focus-visible:shadow-focus"
                style={paintOf(paint(task.workspace_id))}
              >
                <Dot />
                <span className="min-w-0 truncate">{task.title}</span>
                <span
                  className={
                    late
                      ? 'ml-auto shrink-0 text-[13px] font-semibold text-danger-soft'
                      : 'ml-auto shrink-0 text-[13px] font-normal text-fg-3'
                  }
                >
                  {day === null ? 'sem data' : late ? '! Atrasada' : dayName(day, clock.today)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
