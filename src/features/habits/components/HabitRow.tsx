import { Link } from 'react-router'

import { IconCheck } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays } from '@/lib/dates'

import { type HabitView, useHabitMarks } from '../hooks'
import { dayState, type DayState, streakText } from '../logic'

const TRAIL_DAYS = 6
const TRAIL: Record<DayState, string> = {
  done: 'bg-link',
  missed: 'bg-fg-1/18',
  open: 'bg-fg-1/18',
  future: 'bg-fg-1/8',
  paused: 'bg-fg-1/8',
  off: 'bg-fg-1/8',
}

/** Um hábito de hoje numa linha: a linha toda marca, e os pontos contam os seis dias antes. */
export function HabitRow({
  habit,
  today,
  weekStart,
}: {
  habit: HabitView
  today: string
  weekStart: number
}) {
  const mark = useHabitMarks()
  const done = habit.done.has(today)
  const byWorkout = habit.source === 'workouts'
  const row = cn(
    'group flex min-h-14 w-full items-center gap-3 rounded-item border-0 bg-transparent px-0 py-1.5 text-left text-fg-1 no-underline',
    'cursor-pointer hover:bg-hover focus-visible:shadow-focus',
  )
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full',
          done
            ? 'text-on-step shadow-progress step-up'
            : 'inset-ring-[1.5px] inset-ring-line-strong group-hover:inset-ring-link',
        )}
      >
        {done ? <IconCheck size={14} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn('text-[14.5px] leading-snug font-medium break-words', done && 'text-fg-2')}>
          {habit.name}
          <span className="sr-only">, hoje: {done ? 'feito' : 'por fazer'}. </span>
        </span>
        <span className="text-[13px] text-fg-3">
          {streakText(habit, today, weekStart)}
          {byWorkout && !done ? <span className="sr-only">. Marca com um treino: abrir Treinos</span> : null}
        </span>
      </span>
      <span aria-hidden="true" className="flex shrink-0 items-center gap-[5px]">
        {Array.from({ length: TRAIL_DAYS }, (_, i) => addDays(today, i - TRAIL_DAYS)).map((day) => (
          <span key={day} className={cn('size-[9px] rounded-full', TRAIL[dayState(habit, day, today)])} />
        ))}
        <span
          className={cn(
            'size-[13px] rounded-full',
            done ? 'bg-lume shadow-lume' : 'inset-ring-2 inset-ring-lume',
          )}
        />
      </span>
    </>
  )
  if (byWorkout)
    return (
      <Link to="/treinos" title="Marca sozinho quando um treino termina" className={row}>
        {content}
      </Link>
    )
  return (
    <button type="button" aria-pressed={done} onClick={() => mark(habit, today, today)} className={row}>
      {content}
    </button>
  )
}
