import { Link } from 'react-router'

import { IconCheck, IconPlay, IconWorkout } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, weekdayOf } from '@/lib/dates'
import { parseFrequency, scheduledOn } from '@/lib/frequency'

import { type HabitView } from '../hooks'
import { markLabel } from '../labels'
import { asksOn, dayState, onWeekday } from '../logic'

const BY_WORKOUT = 'Marca sozinho quando um treino termina'

/** O próximo dia em que o hábito volta a pedir: "volta na segunda". */
function backOn(habit: HabitView, today: string) {
  const frequency = parseFrequency(habit.frequency)
  const next = [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today, n)).find((d) => scheduledOn(frequency, d))
  return `volta ${onWeekday(weekdayOf(next ?? today))}`
}

type Props = {
  habit: HabitView
  today: string
  weekStart: number
  /** Acabou de ser marcado: o nó aperta. */
  tied: boolean
  onToggle: () => void
  onResume: () => void
}

/** Computador: o dia de hoje na ponta da corda, com a palavra do que dá para fazer. */
export function TodayKnot({
  habit,
  today,
  weekStart,
  tied,
  onToggle,
  onResume,
  shortcut,
}: Props & {
  /** Tecla que marca esta linha. */
  shortcut?: number
}) {
  const state = dayState(habit, today, today)
  const byWorkout = habit.source === 'workouts'
  const base =
    'flex min-h-[46px] w-full items-center justify-center gap-[7px] rounded-full border-0 px-2 text-[14px] font-semibold whitespace-nowrap no-underline'
  const press =
    'cursor-pointer transition-[background-color,box-shadow] duration-(--dur-control) ease-glass focus-visible:shadow-focus!'
  const quiet = 'bg-pin text-fg-2 inset-ring inset-ring-line-strong hover:bg-pin-hover hover:text-fg-1'
  const words = (word: string) => (
    <span>
      {word} <span className="sr-only">{habit.name}</span>
    </span>
  )

  if (state === 'paused')
    return (
      <button type="button" data-now="" onClick={onResume} className={cn(base, press, quiet)}>
        {words('Retomar')}
      </button>
    )
  if (state === 'off')
    return (
      <span className={cn(base, 'px-0! text-[13px]! font-medium! text-fg-3')}>{backOn(habit, today)}</span>
    )
  if (state === 'done') {
    const look = cn(base, 'knot', tied && 'animate-tie')
    if (byWorkout)
      return (
        <span className={look} title={BY_WORKOUT}>
          <IconCheck size={18} />
          Feito
        </span>
      )
    return (
      <button
        type="button"
        data-now=""
        aria-pressed="true"
        onClick={onToggle}
        className={cn(look, press, 'hover:knot-hover')}
      >
        <IconCheck size={18} />
        {words('Feito')}
      </button>
    )
  }
  if (byWorkout)
    return (
      <Link
        to="/treinos"
        data-now=""
        title={BY_WORKOUT}
        className={cn(base, press, 'knot-open hover:knot-open-hover')}
      >
        <IconWorkout size={18} />
        Ir treinar
      </Link>
    )
  return (
    <button
      type="button"
      data-now=""
      aria-pressed="false"
      aria-keyshortcuts={shortcut ? String(shortcut) : undefined}
      title={shortcut ? `Tecla ${shortcut}` : undefined}
      onClick={onToggle}
      className={cn(
        base,
        press,
        asksOn(habit, today, today, weekStart) ? 'knot-open hover:knot-open-hover' : quiet,
      )}
    >
      {words('Marcar')}
    </button>
  )
}

/** Celular: o botão redondo do dia escolhido, ao alcance do polegar. */
export function DayKnot({
  habit,
  day,
  today,
  tied,
  onToggle,
  onResume,
}: Omit<Props, 'weekStart'> & { day: string }) {
  const state = dayState(habit, day, today)
  const label = <span className="sr-only">{markLabel(habit.name, day, today, state)}</span>
  const base = 'grid size-[58px] shrink-0 place-items-center rounded-full border-0 p-0'
  const press = 'cursor-pointer focus-visible:shadow-focus!'
  const quiet = 'bg-fill-strong text-fg-1 inset-ring-[1.5px] inset-ring-line-strong'

  if (habit.source === 'workouts') {
    if (state === 'done')
      return (
        <span className={cn(base, 'knot')} title={BY_WORKOUT}>
          <IconCheck size={24} />
          {label}
        </span>
      )
    if (day === today && state === 'open')
      return (
        <Link to="/treinos" data-now="" title={BY_WORKOUT} className={cn(base, press, quiet)}>
          <IconWorkout size={22} />
          <span className="sr-only">Ir treinar</span>
        </Link>
      )
    if (state !== 'paused') return null
  }
  if (state === 'paused')
    return day === today ? (
      <button type="button" data-now="" onClick={onResume} className={cn(base, press, quiet)}>
        <IconPlay size={20} />
        <span className="sr-only">Retomar {habit.name}</span>
      </button>
    ) : null
  return (
    <button
      type="button"
      data-now=""
      aria-pressed={state === 'done'}
      onClick={onToggle}
      className={cn(
        base,
        press,
        state === 'done'
          ? cn('knot', tied && 'animate-tie')
          : day === today
            ? 'bg-lume/5 inset-ring-2 inset-ring-lume/60'
            : 'bg-agenda-bar/7 inset-ring-2 inset-ring-tick-line/60',
      )}
    >
      {state === 'done' ? <IconCheck size={24} /> : null}
      {label}
    </button>
  )
}
