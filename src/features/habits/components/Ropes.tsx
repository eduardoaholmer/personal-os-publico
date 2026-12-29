import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'

import { Skeleton, useCountUp } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, shortDate, weekdayOf, weekdayShort } from '@/lib/dates'
import { describeFrequency, parseFrequency } from '@/lib/frequency'
import { useWidth } from '@/lib/useWidth'

import { type HabitOverview, type HabitView, useHabitMutations } from '../hooks'
import { markLabel, SPOKEN } from '../labels'
import { canMark, dayState, pausedOn, streakOf, streakText, unitWord, weekCount, weekOf } from '../logic'
import { RECENT_DAYS, RECENT_WIDTH, type RopeLayout, ropeLayout, ropeOf } from '../rope'
import { type useMarking } from '../useMarking'
import { TodayKnot } from './Knot'
import { Rope } from './Rope'

/** A partir daqui uma sequência igual à maior é um recorde que vale dizer. */
const RECORD_FROM = 7
const COUNT_MS = 420

const rowGrid = ({ name, count, gap }: RopeLayout): CSSProperties => ({
  gridTemplateColumns: `${name}px minmax(0, 1fr)${count ? ` ${count}px` : ''}`,
  columnGap: gap,
})
const dayGrid = ({ older, now }: RopeLayout) =>
  ({
    gridTemplateColumns: `${older ? `repeat(${older}, minmax(0, 1fr)) ` : ''}repeat(${RECENT_DAYS}, ${RECENT_WIDTH}px) ${now}px`,
    '--now': `${now}px`,
  }) as CSSProperties

/** Computador e tablet: uma corda por hábito, com os últimos sete dias largos e hoje na ponta. */
export function Ropes({
  overview,
  marking: { shine, toggle },
  selected,
  fresh,
  onSelect,
}: {
  overview: HabitOverview
  marking: ReturnType<typeof useMarking>
  selected: string | undefined
  /** O hábito que acabou de nascer. */
  fresh: string | null
  onSelect: (id: string) => void
}) {
  const { habits, today, weekStart } = overview
  const { setPaused } = useHabitMutations(today)

  // De 1 a 9: marca hoje na linha daquele hábito.
  const markByKey = useRef<(n: number) => boolean>(() => false)
  useEffect(() => {
    markByKey.current = (n) => {
      const habit = habits[n - 1]
      if (!habit || habit.source !== 'manual' || !['done', 'open'].includes(dayState(habit, today, today)))
        return false
      toggle(habit, today)
      return true
    }
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (!/^[1-9]$/.test(event.key) || document.querySelector('dialog[open]')) return
      const at = event.target
      if (at instanceof HTMLElement && (at.isContentEditable || at.matches('input, textarea, select'))) return
      if (markByKey.current(Number(event.key))) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <RopeFrame today={today} weekStart={weekStart}>
      {(layout) => (
        <ul aria-label="Hábitos" className="relative m-0 flex list-none flex-col p-0">
          {habits.map((habit, i) => (
            <Row
              key={habit.id}
              habit={habit}
              overview={overview}
              layout={layout}
              shortcut={i < 9 && habit.source === 'manual' ? i + 1 : undefined}
              selected={habit.id === selected}
              divider={i > 0 && habit.id !== selected && habits[i - 1]?.id !== selected}
              fresh={habit.id === fresh}
              shine={
                shine.habit === habit.id
                  ? { key: shine.n, delay: 0 }
                  : shine.habit === null
                    ? { key: shine.n, delay: i * 90 }
                    : null
              }
              onSelect={() => onSelect(habit.id)}
              onToggle={(day) => toggle(habit, day)}
              onResume={() => setPaused(habit, false)}
            />
          ))}
        </ul>
      )}
    </RopeFrame>
  )
}

/** Enquanto carrega, os dias e a coluna de hoje já aparecem. Só as cordas esperam. */
export function RopesLoading({ today, weekStart }: { today: string; weekStart: number }) {
  return (
    <RopeFrame today={today} weekStart={weekStart}>
      {(layout) => (
        <div className="relative flex flex-col">
          {[62, 100, 44].map((width) => (
            <div key={width} className="grid min-h-16 items-center px-2.5" style={rowGrid(layout)}>
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-6 rounded-full!" style={{ width: `${width}%` }} />
            </div>
          ))}
        </div>
      )}
    </RopeFrame>
  )
}

/** As datas em cima e a faixa de hoje atrás das linhas. */
function RopeFrame({
  today,
  weekStart,
  children,
}: {
  today: string
  weekStart: number
  children: (layout: RopeLayout) => ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // A largura já vem com a margem negativa, que o respiro das linhas devolve.
  const width = useWidth(ref)
  const layout = ropeLayout(width ? width - 20 : 0)
  const { older, name, count, gap, now } = layout
  const back = older + RECENT_DAYS
  const fine = width
    ? (width - 20 - name - (count ? count + gap : 0) - gap - now - RECENT_DAYS * 44) / older
    : 8

  return (
    <div ref={ref} className="relative -mx-2.5">
      <i
        aria-hidden="true"
        className="absolute inset-y-0 rounded-[18px] bg-lume/5 inset-ring inset-ring-lume/10"
        style={{ right: 10 + (count ? count + gap : 0), width: now - 2 }}
      />
      <div aria-hidden="true" className="relative grid min-h-[46px] px-2.5" style={rowGrid(layout)}>
        <span />
        <div className="grid" style={dayGrid(layout)}>
          {Array.from({ length: older }, (_, i) => i - back)
            .filter(
              (offset) =>
                weekdayOf(addDays(today, offset)) === weekStart && (-RECENT_DAYS - offset) * fine > 40,
            )
            .map((offset) => (
              <span
                key={offset}
                className="row-start-1 self-end border-0 border-l border-line pb-[9px] pl-[5px] text-[12.5px] whitespace-nowrap text-fg-3"
                style={{ gridColumn: `${offset + back + 1} / span 7` }}
              >
                {shortDate(addDays(today, offset))}
              </span>
            ))}
          {Array.from({ length: RECENT_DAYS + 1 }, (_, i) => i - RECENT_DAYS).map((offset) => {
            const day = addDays(today, offset)
            return (
              <span
                key={offset}
                className={cn(
                  'row-start-1 flex flex-col items-center justify-end pb-[7px] text-[12.5px] leading-[1.3]',
                  offset ? 'text-fg-3' : 'text-lume',
                )}
                style={{ gridColumn: offset + back + 1 }}
              >
                {offset ? weekdayShort(day) : 'hoje'}
                <b
                  className={cn(
                    'font-display text-[14.5px] font-semibold',
                    offset ? 'text-fg-2' : 'text-lume',
                  )}
                >
                  {Number(day.slice(8))}
                </b>
              </span>
            )
          })}
        </div>
      </div>
      {children(layout)}
    </div>
  )
}

function Row({
  habit,
  overview: { today, weekStart },
  layout,
  shortcut,
  selected,
  divider,
  fresh,
  shine,
  onSelect,
  onToggle,
  onResume,
}: {
  habit: HabitView
  overview: HabitOverview
  layout: RopeLayout
  shortcut: number | undefined
  selected: boolean
  divider: boolean
  fresh: boolean
  shine: { key: number; delay: number } | null
  onSelect: () => void
  onToggle: (day: string) => void
  onResume: () => void
}) {
  const back = layout.older + RECENT_DAYS
  const { current, best, unit } = streakOf(habit, today, weekStart)
  const paused = pausedOn(habit.pauses, today)
  const shown = useCountUp(current, COUNT_MS)
  const weekly = parseFrequency(habit.frequency).kind === 'week'
  const { done, total } = weekCount(habit, weekOf(today, weekStart))
  const what = weekly ? `${done} de ${total} nesta semana` : describeFrequency(habit.frequency)
  const streak = current ? `${current} ${unitWord(current, unit)}` : streakText(habit, today, weekStart)

  return (
    <li
      data-habit={habit.id}
      className={cn(
        'relative grid min-h-16 items-stretch rounded-[18px] px-2.5',
        selected && 'bg-agenda-bar/8',
        fresh && 'animate-land',
      )}
      style={rowGrid(layout)}
    >
      {divider ? <i aria-hidden="true" className="absolute inset-x-2.5 top-0 h-px bg-divider" /> : null}
      <button
        type="button"
        aria-current={selected || undefined}
        onClick={onSelect}
        className="group -mx-2 flex min-w-0 cursor-pointer flex-col justify-center gap-px rounded-item border-0 bg-transparent px-2 py-1.5 text-left text-fg-1 focus-visible:shadow-focus"
      >
        <b className="line-clamp-2 text-[15px] leading-[1.3] font-semibold break-words group-hover:text-rope-to">
          {habit.name}
        </b>
        <span className="text-[13px] text-fg-3">
          {what}
          {layout.count ? (
            <span className="sr-only">. {streakText(habit, today, weekStart)}</span>
          ) : (
            <>
              {' '}
              · <span className="whitespace-nowrap">{lower(streak)}</span>
            </>
          )}
        </span>
      </button>
      <div className="relative grid items-center" style={dayGrid(layout)}>
        <Rope pieces={ropeOf(habit, today, weekStart, back)} back={back} shine={shine} />
        <span
          className="relative z-2 row-start-1 grid pr-[9px] pl-[7px]"
          style={{ gridColumn: `${back + 1}` }}
        >
          <TodayKnot
            habit={habit}
            today={today}
            weekStart={weekStart}
            tied={shine !== null}
            shortcut={shortcut}
            onToggle={() => onToggle(today)}
            onResume={onResume}
          />
        </span>
        {Array.from({ length: RECENT_DAYS }, (_, i) => (
          <PastDay
            key={i}
            habit={habit}
            day={addDays(today, i - RECENT_DAYS)}
            today={today}
            column={layout.older + i + 1}
            onToggle={onToggle}
          />
        ))}
      </div>
      {layout.count ? (
        <span aria-hidden="true" className="flex items-center gap-1.5 whitespace-nowrap">
          <b className="font-display text-[28px] leading-none font-semibold tracking-[-0.045em] tabular min-[83.1875rem]:text-[30px]">
            {Math.round(shown)}
          </b>
          <span className="text-[13px] leading-tight text-fg-2">
            {paused ? 'em pausa' : unitWord(current, unit)}
            {!paused && current >= RECORD_FROM && current === best ? (
              <span className="block font-semibold text-tick-on">recorde</span>
            ) : null}
          </span>
        </span>
      ) : null}
    </li>
  )
}

const lower = (text: string) => text.charAt(0).toLocaleLowerCase('pt-BR') + text.slice(1)

/** Um dos sete dias largos: um toque emenda o furo, outro desfaz. */
function PastDay({
  habit,
  day,
  today,
  column,
  onToggle,
}: {
  habit: HabitView
  day: string
  today: string
  column: number
  onToggle: (day: string) => void
}) {
  const state = dayState(habit, day, today)
  const place = 'relative z-2 row-start-1 grid h-[46px] place-items-center rounded-[14px]'
  const label = markLabel(habit.name, day, today, state)
  const dot = <i aria-hidden="true" className="block size-[5px] rounded-full bg-rope-dot" />

  if (habit.source === 'workouts')
    return state === 'done' ? (
      <span role="img" aria-label={label} className={place} style={{ gridColumn: column }}>
        {dot}
      </span>
    ) : null
  if (!canMark(day, today) || state === 'off' || state === 'paused') return null
  return (
    <button
      type="button"
      aria-pressed={state === 'done'}
      title={SPOKEN[state]}
      onClick={() => onToggle(day)}
      className={cn(
        place,
        'group cursor-pointer border-0 bg-transparent p-0 hover:bg-fg-1/10 focus-visible:shadow-focus',
      )}
      style={{ gridColumn: column }}
    >
      {state === 'done' ? (
        dot
      ) : (
        <i
          aria-hidden="true"
          className={cn(
            'block rounded-full inset-ring-[1.5px] group-hover:bg-agenda-bar/35 group-hover:inset-ring-rope-to',
            state === 'missed'
              ? 'size-6 bg-agenda-bar/9 inset-ring-tick-line/85'
              : 'size-3.5 bg-(--knot-open) inset-ring-tick-line/45',
          )}
        />
      )}
      <span className="sr-only">{label}</span>
    </button>
  )
}
