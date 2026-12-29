import { cn } from '@/lib/cn'
import { addDays, weekdayShort } from '@/lib/dates'
import { parseFrequency } from '@/lib/frequency'

import { type HabitOverview, type HabitView, useHabitMutations } from '../hooks'
import {
  askedList,
  askedOn,
  canMark,
  dayState,
  pausedOn,
  streakOf,
  streakText,
  weekCount,
  weekOf,
} from '../logic'
import { RECENT_DAYS, ropeOf } from '../rope'
import { type useMarking } from '../useMarking'
import { DayKnot } from './Knot'
import { Rope } from './Rope'

/** Dias da corda pequena, embaixo do nome. */
const MINI_BACK = 20

/** Celular: um dia por vez, com o botão grande ao alcance do polegar. */
export function Days({
  overview,
  marking: { shine, toggle },
  day,
  fresh,
  onDay,
  onSelect,
}: {
  overview: HabitOverview
  marking: ReturnType<typeof useMarking>
  day: string
  fresh: string | null
  onDay: (day: string) => void
  onSelect: (id: string) => void
}) {
  const { habits, today, weekStart } = overview
  const { setPaused } = useHabitMutations(today)
  const asked = new Set(askedList(habits, day, today, weekStart))
  // Por semana, qualquer dia pode ser marcado. O que está em pausa fica à vista para retomar.
  const isOpen = (habit: HabitView) =>
    asked.has(habit) ||
    (day === today && pausedOn(habit.pauses, today)) ||
    (habit.source === 'manual' && dayState(habit, day, today) === 'open' && canMark(day, today))
  const open = habits.filter(isOpen)
  const free = habits.filter((h) => !isOpen(h))

  const card = (habit: HabitView, marks: boolean) => {
    const pieces = ropeOf(habit, today, weekStart, MINI_BACK)
    return (
      <li
        key={habit.id}
        data-habit={habit.id}
        className={cn(
          'flex items-center gap-3.5 border-t border-divider px-1 py-[11px]',
          habit.id === fresh && 'animate-land',
        )}
      >
        <button
          type="button"
          onClick={() => onSelect(habit.id)}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col gap-0.5 rounded-item border-0 bg-transparent p-0 text-left text-fg-1 focus-visible:shadow-focus"
        >
          <b className="text-[15.5px] leading-[1.3] font-semibold break-words">{habit.name}</b>
          <span className="text-[13px] text-fg-3">{summary(habit, day, today, weekStart)}</span>
          {pieces.length ? (
            <span
              aria-hidden="true"
              className="mt-1.5 grid h-3.5 w-full max-w-[236px] items-center"
              style={{ gridTemplateColumns: `repeat(${MINI_BACK + 1}, minmax(0, 1fr))` }}
            >
              <Rope
                mini
                pieces={pieces}
                back={MINI_BACK}
                shine={
                  shine.habit === habit.id || shine.habit === null
                    ? { key: shine.n, delay: shine.habit ? 0 : habits.indexOf(habit) * 90 }
                    : null
                }
              />
            </span>
          ) : null}
        </button>
        {marks ? (
          <DayKnot
            habit={habit}
            day={day}
            today={today}
            tied={shine.habit === habit.id || (shine.habit === null && day === today)}
            onToggle={() => toggle(habit, day)}
            onResume={() => setPaused(habit, false)}
          />
        ) : null}
      </li>
    )
  }

  return (
    <>
      <DayStrip overview={overview} day={day} onDay={onDay} />
      {open.length ? (
        <ul aria-label="Hábitos" className="m-0 flex list-none flex-col p-0">
          {open.map((habit) => card(habit, true))}
        </ul>
      ) : null}
      {free.length ? (
        <>
          <h2 className="m-0 px-1 pt-1.5 text-[13px] font-normal text-fg-3">
            {day === today ? 'Hoje não tem' : 'Neste dia não tem'}
          </h2>
          <ul aria-label="Fora do dia" className="m-0 flex list-none flex-col p-0">
            {free.map((habit) => card(habit, false))}
          </ul>
        </>
      ) : null}
    </>
  )
}

/** Os oito dias que ainda se marcam, cada um com quanto já foi. */
export function DayStrip({
  overview: { habits, today, weekStart },
  day,
  onDay,
}: {
  overview: HabitOverview
  day: string
  onDay?: (day: string) => void
}) {
  return (
    <div role="group" aria-label="Dia" className="-mx-1 grid grid-cols-8 gap-[3px]">
      {Array.from({ length: RECENT_DAYS + 1 }, (_, i) => addDays(today, i - RECENT_DAYS)).map((d) => {
        const { done, total } = askedOn(habits, d, today, weekStart)
        const now = d === today
        const on = d === day
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            disabled={!onDay}
            onClick={() => onDay?.(d)}
            className={cn(
              'flex min-h-[62px] cursor-pointer flex-col items-center gap-px rounded-control border-0 px-0 pt-[7px] pb-0 text-[12.5px] focus-visible:shadow-focus!',
              now ? 'text-lume' : on ? 'text-fg-1' : 'text-fg-3',
              !on
                ? 'bg-transparent'
                : now
                  ? 'bg-lume/10 inset-ring inset-ring-lume/40'
                  : 'bg-fg-1/9 inset-ring inset-ring-line-strong',
            )}
          >
            <span>{now ? 'hoje' : weekdayShort(d)} </span>
            <b
              className={cn(
                'font-display text-[16px] leading-[1.35] font-semibold tabular',
                now ? 'text-lume' : 'text-fg-1',
              )}
            >
              {Number(d.slice(8))}
            </b>
            <i
              aria-hidden="true"
              className="mt-[3px] block h-1 w-[22px] overflow-hidden rounded-full bg-agenda-bar/20"
            >
              <i
                className="block h-full rounded-full bg-agenda-bar"
                style={{ width: total ? `${(done / total) * 100}%` : 0 }}
              />
            </i>
            {total ? (
              <span className="sr-only">
                {' '}
                {done} de {total}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

/** "2 de 3 na semana · 5 seguidas" ou só a sequência. */
function summary(habit: HabitView, day: string, today: string, weekStart: number) {
  const text = streakText(habit, today, weekStart)
  if (parseFrequency(habit.frequency).kind !== 'week' || pausedOn(habit.pauses, today)) return text
  const week = weekOf(day, weekStart)
  const { done, total } = weekCount(habit, week)
  const { current } = streakOf(habit, today, weekStart)
  const of = `${done} de ${total} na semana${week.includes(today) ? '' : ' passada'}`
  return current ? `${of} · ${current} ${current === 1 ? 'seguida' : 'seguidas'}` : of
}
