import { type ReactNode, type RefObject, useRef, useState } from 'react'

import { Button, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'
import { shortDate } from '@/lib/dates'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { dueDay } from '../grouping'
import { tasksCount } from '../labels'
import { type Task } from '../types'
import { dayTasks, quickDays } from '../weeks'
import { Stroke } from './Stroke'

const MAX_STROKES = 8

type Props = {
  task: Task | null
  anchor: RefObject<HTMLElement | null>
  tasks: Task[]
  today: string
  timeZone: string
  /** O que a agenda já tem no dia ("2h de agenda"). Vem da camada do app. */
  agenda?: (day: string) => ReactNode
  onChoose: (task: Task, day: string | null) => void
  onClose: () => void
}

/** "Quando?": adiar em dois toques, vendo o que cada dia já tem. */
export function WhenMenu({ task, anchor, tasks, today, timeZone, agenda, onChoose, onClose }: Props) {
  return (
    <Popover open={task !== null} onClose={onClose} title="Quando?" anchor={anchor}>
      {task ? (
        <Options
          task={task}
          tasks={tasks}
          today={today}
          timeZone={timeZone}
          agenda={agenda}
          onChoose={(day) => {
            onClose()
            onChoose(task, day)
          }}
        />
      ) : null}
    </Popover>
  )
}

function Options({
  task,
  tasks,
  today,
  timeZone,
  agenda,
  onChoose,
}: Pick<Props, 'tasks' | 'today' | 'timeZone' | 'agenda'> & {
  task: Task
  onChoose: (day: string | null) => void
}) {
  const current = dueDay(task, timeZone)
  const others = tasks.filter((t) => t.id !== task.id)
  return (
    <>
      <p className="m-0 text-[13.5px] break-words text-fg-2">{task.title}</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {quickDays(today).map(({ day, label }, i) => {
          const n = dayTasks(others, day, timeZone).open.length
          return (
            <Option
              key={day}
              first={i === 0}
              label={i < 2 ? label : `${label}, ${Number(day.slice(8))}`}
              note={
                <>
                  {tasksCount(n)}
                  {agenda?.(day)}
                </>
              }
              chosen={current === day}
              now={i === 0}
              strokes={n}
              onClick={() => onChoose(day)}
            />
          )
        })}
        {current ? (
          <Option label="Sem data" note="Espera você escolher um dia" onClick={() => onChoose(null)} />
        ) : null}
      </ul>
      <OtherDay current={current} today={today} onChoose={onChoose} />
    </>
  )
}

function Option({
  label,
  note,
  chosen = false,
  now = false,
  strokes = 0,
  first = false,
  onClick,
}: {
  label: string
  note: ReactNode
  chosen?: boolean
  now?: boolean
  strokes?: number
  first?: boolean
  onClick: () => void
}) {
  return (
    <li className="border-t border-divider first:border-t-0">
      <button
        type="button"
        data-autofocus={first ? '' : undefined}
        aria-pressed={chosen}
        onClick={onClick}
        className={cn(
          'flex min-h-[58px] w-full cursor-pointer items-center gap-3 rounded-control border-0 px-3 py-2 text-left text-fg-1 focus-visible:shadow-focus',
          chosen ? (now ? 'bg-lume-dim' : 'bg-fill-active') : 'bg-transparent hover:bg-hover',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug font-medium">{label}</span>{' '}
          <span className={cn('block text-[13.5px] leading-snug', chosen ? 'text-fg-2' : 'text-fg-3')}>
            {note}
          </span>
        </span>
        <span aria-hidden="true" className="flex gap-1">
          {Array.from({ length: Math.min(MAX_STROKES, strokes) }, (_, i) => (
            <Stroke key={i} tone={now ? 'today' : 'open'} className="h-5 w-1.5" />
          ))}
        </span>
      </button>
    </li>
  )
}

/**
 * Com mouse, o dia escolhido no calendário vale na hora. Digitado, espera Enter ou "Mudar". No toque
 * também espera: há celular que preenche hoje só de abrir o calendário.
 */
function OtherDay({
  current,
  today,
  onChoose,
}: {
  current: string | null
  today: string
  onChoose: (day: string) => void
}) {
  const initial = current && current >= today ? current : ''
  const [value, setValue] = useState(initial)
  const typing = useRef(false)
  const mouse = useMediaQuery('(pointer: fine)')
  const ready = value !== initial && value >= today
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) onChoose(value)
      }}
      className="flex items-center gap-2 border-t border-divider pt-3"
    >
      <label className="flex min-h-[46px] min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-full border border-line bg-fill px-3.5 text-[13.5px] font-medium text-fg-2 focus-within:shadow-focus">
        <span className="shrink-0">Outro dia</span>
        <input
          type="date"
          min={today}
          value={value}
          onKeyDown={(event) => {
            typing.current = event.key !== 'Enter' && event.key !== ' '
          }}
          onChange={(event) => {
            setValue(event.target.value)
            if (mouse && !typing.current && event.target.value >= today) onChoose(event.target.value)
          }}
          className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] text-fg-1 [color-scheme:dark] outline-none focus-visible:shadow-none"
        />
      </label>
      {ready ? (
        <Button type="submit" size="sm">
          Mudar <span className="sr-only">para {shortDate(value)}</span>
        </Button>
      ) : null}
    </form>
  )
}
