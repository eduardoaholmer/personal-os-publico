import { useRef, useState } from 'react'

import {
  IconCalendar,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCode,
  IconHabit,
  IconStudy,
  IconWorkout,
  Popover,
  Skeleton,
} from '@/components/ui'
import { workText } from '@/features/projects'
import { hours } from '@/features/studies'
import { Stroke } from '@/features/tasks'
import { cn } from '@/lib/cn'

import { type Review } from '../hooks'
import { type PastDay, weekLabel, WEEKS_BACK } from '../logic'
import { count, dayTitle, pastText } from '../words'
import { Dashes, DayName, Diamond, Quiet, rowClass, ZoneHeader } from './parts'

type Props = {
  review: Review
  /** O que está sendo decidido agora: o traço dele pulsa. */
  current: string | undefined
  /** Quantas semanas para trás. */
  onWeek: (back: number) => void
  className?: string
}

/** Até aqui cabem todos os traços; passou, ficam cinco e a conta do resto. */
const MAX_STROKES = 7
const shown = (n: number) => (n > MAX_STROKES ? 5 : n)

/** A semana revisada, dia a dia: um traço por tarefa feita, losango é marco, vermelho é o que venceu ali. */
export function PastWeek({ review, current, onWeek, className }: Props) {
  const { past, back, reviewed, today, empty, history } = review
  const [open, setOpen] = useState<string | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const done = past.reduce((sum, day) => sum + day.tasks.length, 0)
  const waiting = history.needed && history.isPending && !history.stuck
  const missing = history.needed && (history.isError || history.stuck)
  const chosen = past.find((day) => day.day === open)

  return (
    <section aria-label="A semana que passou" className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <ZoneHeader
        title={weekLabel(reviewed)}
        note={done && !waiting && !missing ? count(done, 'feita', 'feitas') : undefined}
      >
        {[
          { step: 1, name: 'Semana anterior', off: empty || back >= WEEKS_BACK, Icon: IconChevronLeft },
          { step: -1, name: 'Semana seguinte', off: back === 0, Icon: IconChevronRight },
        ].map(({ step, name, off, Icon }) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            // Continua com o foco na ponta: quem usa teclado não se perde.
            aria-disabled={off}
            onClick={() => (off ? undefined : onWeek(back + step))}
            className={cn(
              'grid size-11 place-items-center rounded-control border-0 bg-transparent focus-visible:shadow-focus',
              off ? 'cursor-default text-fg-3/40' : 'cursor-pointer text-fg-2 hover:bg-hover hover:text-fg-1',
            )}
          >
            <Icon size={18} />
          </button>
        ))}
      </ZoneHeader>
      {missing ? (
        <p role="status" className="m-0 text-[13px] text-fg-2">
          {history.stuck
            ? 'Sem internet para buscar as tarefas desta semana.'
            : 'As tarefas desta semana não vieram.'}{' '}
          <button
            type="button"
            onClick={history.refetch}
            className="min-h-11 cursor-pointer border-0 bg-transparent px-1 font-medium text-link focus-visible:shadow-focus"
          >
            Tentar de novo
          </button>
        </p>
      ) : null}
      <ol aria-busy={waiting} className="m-0 flex flex-1 list-none flex-col p-0">
        {past.map((day) => (
          <li key={day.day} className="flex flex-1 border-t border-divider">
            {day.day > today ? (
              <div className={cn(rowClass, 'opacity-45')}>
                <DayName day={day.day} today={today} />
                <span className="sr-only">ainda vem</span>
              </div>
            ) : (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => {
                  anchor.current = event.currentTarget
                  setOpen(day.day)
                }}
                className={cn(rowClass, 'cursor-pointer hover:bg-hover focus-visible:shadow-focus')}
              >
                <DayName day={day.day} today={today} />
                <span className="sr-only">: {waiting ? 'carregando' : pastText(day)}</span>
                {waiting ? (
                  <Skeleton className="h-2 w-16" />
                ) : (
                  <Marks day={day} current={current} blank={empty} today={today} />
                )}
              </button>
            )}
          </li>
        ))}
      </ol>
      <Popover
        open={Boolean(chosen)}
        onClose={() => setOpen(null)}
        title={chosen ? dayTitle(chosen.day) : ''}
        anchor={anchor}
        beside
      >
        {chosen ? <DayCard day={chosen} review={review} /> : null}
      </Popover>
    </section>
  )
}

function Marks({
  day,
  current,
  blank,
  today,
}: {
  day: PastDay
  current?: string
  blank: boolean
  today: string
}) {
  const { tasks, milestones, late } = day
  const other = [
    { on: day.workouts.length > 0, Icon: IconWorkout, key: 'treino' },
    { on: day.study > 0, Icon: IconStudy, key: 'estudo' },
    { on: day.meetings.length > 0, Icon: IconCalendar, key: 'agenda' },
    { on: day.code.length > 0, Icon: IconCode, key: 'codigo' },
  ].filter(({ on }) => on)
  const nothing = !tasks.length && !milestones.length && !late.length && !other.length
  const more = (n: number) =>
    n > shown(n) ? <span className="text-[12px] text-fg-2 tabular">+{n - shown(n)}</span> : null
  return (
    <>
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-wrap items-center gap-[5px]">
        {tasks.slice(0, shown(tasks.length)).map((task) => (
          <Stroke key={task.id} tone="done" className="h-2 w-3 min-[83.1875rem]:w-[15px]" />
        ))}
        {more(tasks.length)}
        {milestones.map((milestone) => (
          <Diamond key={milestone.id} />
        ))}
        {late.length ? <b className="-mr-0.5 ml-0.5 text-[13px] text-danger-soft">!</b> : null}
        {late
          .slice(0, shown(late.length))
          .map((item) =>
            item.kind === 'task' ? (
              <Stroke
                key={item.key}
                tone="late"
                className={cn('h-2 w-3 min-[83.1875rem]:w-[15px]', item.key === current && 'animate-ember')}
              />
            ) : (
              <Diamond key={item.key} late className={item.key === current ? 'animate-ember' : undefined} />
            ),
          )}
        {more(late.length)}
        {nothing ? (
          blank ? (
            <Dashes />
          ) : (
            <Quiet>{day.day === today ? 'nada ainda' : 'nada concluído'}</Quiet>
          )
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-fg-3 min-[83.1875rem]:gap-[9px]">
        {other.map(({ Icon, key }) => (
          <Icon key={key} size={16} />
        ))}
      </span>
    </>
  )
}

/** O que teve no dia, com nome. */
function DayCard({ day, review }: { day: PastDay; review: Review }) {
  const { names } = review
  const habits = review.habitsOn(day.day)
  const place = (id: string | null) => (id ? (names.spaces.get(id) ?? '') : 'Google Agenda')
  const rows = [
    ...day.tasks.map((task) => ({
      key: task.id,
      icon: <IconCheck size={17} className="text-link" />,
      text: task.title,
      note: names.projects.get(task.project_id ?? '')?.name ?? place(task.workspace_id),
    })),
    ...day.milestones.map((milestone) => ({
      key: milestone.id,
      icon: <Diamond />,
      text: milestone.name,
      note: `Marco · ${names.projects.get(milestone.project_id)?.name ?? ''}`,
    })),
    ...day.late.map((item) => ({
      key: item.key,
      icon: <b className="text-danger-soft">!</b>,
      text: item.title,
      note: 'Venceu neste dia',
    })),
    ...day.workouts.map((session) => ({
      key: session.id,
      icon: <IconWorkout size={17} className="text-fg-3" />,
      text: session.name || 'Treino',
      note: 'Treino',
    })),
    ...(day.study
      ? [
          {
            key: 'estudo',
            icon: <IconStudy size={17} className="text-fg-3" />,
            text: `${hours(day.study)} de estudo`,
            note: '',
          },
        ]
      : []),
    ...day.meetings.map((meeting) => ({
      key: meeting.key,
      icon: <IconCalendar size={17} className="text-fg-3" />,
      text: meeting.title,
      note: place(meeting.workspaceId),
    })),
    ...day.code.map((work) => ({
      key: `codigo:${work.project}`,
      icon: <IconCode size={17} className="text-fg-3" />,
      text: workText(work),
      note: work.project,
    })),
    ...(habits.done
      ? [
          {
            key: 'habitos',
            icon: <IconHabit size={17} className="text-fg-3" />,
            text: `${habits.done} de ${count(habits.total, 'hábito', 'hábitos')}`,
            note: '',
          },
        ]
      : []),
  ]
  if (!rows.length) return <p className="m-0 pb-2 text-[13.5px] text-fg-2">Nada concluído neste dia.</p>
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map(({ key, icon, text, note }) => (
        <li
          key={key}
          className="flex min-h-12 items-center gap-3 border-t border-divider py-1.5 first:border-t-0"
        >
          <span className="grid w-[18px] shrink-0 place-items-center">{icon}</span>
          <span className="min-w-0 flex-1 text-[14px] leading-snug font-medium break-words">
            {text}
            {note && note !== text ? (
              <span className="block text-[12.5px] font-normal text-fg-3">{note}</span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  )
}
