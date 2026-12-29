import { useEffect, useMemo, useRef } from 'react'

import { Button, IconArrowUp, Led, Pane, SlideButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { localDateKey, weekdayName, weekdayShort } from '@/lib/dates'

import { useStartWorkout, type WorkoutOverview } from '../hooks'
import { agoLabel, count } from '../labels'
import { durationLabel, expectedMinutes, kgLabel, planLabel } from '../logic'
import { plateHeight, setsOf, topLoad } from '../plates'
import { trainedWeek } from '../progress'
import { type Exercise, type Workout } from '../types'
import { Barbell, Stack } from './Barbell'
import { Plate } from './Plate'

export const HERO_PANE =
  'overflow-hidden px-4! pt-[18px]! pb-3.5! md:gap-[18px]! md:px-6! md:pt-[22px]! md:pb-6!'

/** Quantos treinos a semana já teve, em letreiro, e os dias em que eles saíram. */
export function Score({ overview }: { overview: WorkoutOverview }) {
  const { doneThisWeek, history, today, timeZone } = overview
  const last = history[0]
  const lastDay = last ? localDateKey(new Date(last.started_at), timeZone) : ''
  return (
    <div className="flex min-h-[50px] flex-wrap items-center gap-3.5 md:min-h-[62px] md:flex-nowrap md:gap-5">
      <Led text={String(doneThisWeek)} className="h-[46px] md:h-[58px]" />
      <p className="m-0 min-w-0 flex-1 text-[16px] leading-[1.3] tracking-[-0.02em] text-fg-2 md:text-[18px]">
        <span className="sr-only">{doneThisWeek}</span> {doneThisWeek === 1 ? 'treino' : 'treinos'} nesta
        semana
        <strong className="block font-semibold break-words text-fg-1">
          {!last
            ? 'O primeiro é hoje?'
            : lastDay === today
              ? `${last.name} feito hoje, em ${durationLabel(Date.parse(last.finished_at as string) - Date.parse(last.started_at))}`
              : `O último foi ${last.name}, ${agoLabel(lastDay, today)}`}
        </strong>
      </p>
      <Week overview={overview} />
    </div>
  )
}

function Week({ overview: { history, firstDay, today, timeZone } }: { overview: WorkoutOverview }) {
  const days = trainedWeek(history, firstDay, timeZone)
  return (
    <ol
      aria-label="Esta semana"
      className="m-0 grid w-full shrink-0 list-none grid-cols-7 gap-0.5 p-0 md:w-auto md:grid-cols-[repeat(7,44px)]"
    >
      {days.map(({ day, names }) => {
        const now = day === today
        const tone = names.length ? 'done' : now ? 'plan' : null
        return (
          <li
            key={day}
            className={cn(
              'flex flex-col items-center gap-[7px] text-[12.5px]',
              now ? 'font-semibold text-lume' : 'text-fg-3',
            )}
          >
            <span
              aria-hidden="true"
              className="relative flex h-[30px] w-[34px] items-center justify-center gap-[3px]"
            >
              <i
                className={cn(
                  'absolute inset-x-[3px] top-1/2 h-[3px] -translate-y-1/2 rounded-full',
                  now ? 'bg-lume/50' : 'bg-agenda-bar/28',
                )}
              />
              {tone ? (
                <>
                  <Plate tone={tone} className="w-[7px] rounded-[3px]" height={87} />
                  <Plate tone={tone} className="w-[7px] rounded-[3px]" height={87} />
                </>
              ) : null}
            </span>
            <span aria-hidden="true">{now ? 'hoje' : weekdayShort(day)}</span>
            <span className="sr-only">
              {now ? 'Hoje' : weekdayName(day)}:{' '}
              {names.length ? names.join(' e ') : now ? 'ainda sem treino' : 'sem treino'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** O botão que sobe a carga na ficha. Só existe quando os dois últimos treinos saíram inteiros. */
export function RaiseButton({
  exercise,
  to,
  onRaise,
  className,
}: {
  exercise: Exercise
  to: number
  onRaise: (exercise: Exercise, kg: number) => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={() => onRaise(exercise, to)}
      className={cn(
        'relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 bg-transparent px-3.5 text-[13.5px] font-semibold whitespace-nowrap text-rope-to',
        'before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:bg-agenda-bar/16 before:inset-ring before:inset-ring-plate-line hover:before:bg-agenda-bar/28 focus-visible:shadow-focus',
        className,
      )}
    >
      <IconArrowUp size={15} className="relative" />
      <span className="relative">
        Subir <span className="sr-only">{exercise.name}</span> para {kgLabel(to)}
      </span>
    </button>
  )
}

export type Load = { exercise: Exercise; raise: number | null }

/** A ficha escolhida como uma barra carregada, as outras a um toque e o começo do treino. */
export function Hero({
  overview,
  workout,
  loads,
  selected,
  raised,
  phone,
  wide,
  onWorkout,
  onSelect,
  onRaise,
  onEdit,
}: {
  overview: WorkoutOverview
  workout: Workout
  loads: Load[]
  /** O exercício aberto em Cargas. */
  selected: string | undefined
  /** Os que acabaram de subir: as anilhas deles batem. */
  raised: string[]
  phone: boolean
  /** Cabem seis exercícios lado a lado. */
  wide: boolean
  onWorkout: (id: string) => void
  onSelect: (id: string) => void
  onRaise: (exercise: Exercise, kg: number) => void
  onEdit: () => void
}) {
  const start = useStartWorkout()
  const { exercises } = workout
  const sets = `${count(setsOf(exercises), 'série', 'séries')}, cerca de ${durationLabel(
    expectedMinutes(workout, overview.sessions) * 60_000,
  )}`
  const slide =
    overview.running || !exercises.length ? null : (
      <SlideButton
        onDone={() => start(workout)}
        className="md:w-[300px]! md:shrink-0 min-[83.1875rem]:w-[360px]!"
      >
        Deslize para começar
      </SlideButton>
    )
  const bar = exercises.length ? (
    phone ? (
      <Rack workout={workout} loads={loads} raised={raised} onSelect={onSelect} onRaise={onRaise} />
    ) : (
      <Bar
        workout={workout}
        loads={loads}
        raised={raised}
        selected={selected}
        max={wide ? 6 : 3}
        onSelect={onSelect}
        onRaise={onRaise}
      />
    )
  ) : (
    <p className="m-0 py-4 text-[14.5px] text-fg-2">Esta ficha está sem exercícios.</p>
  )
  const edit = (
    <Button
      variant="text"
      size="sm"
      className="text-[14px]! max-md:-my-1 max-md:self-center"
      onClick={onEdit}
    >
      Editar ficha
    </Button>
  )

  return (
    <Pane aria-label={workout.name} className={cn(HERO_PANE, 'min-[73.75rem]:col-span-2')}>
      <Score overview={overview} />
      <Tabs overview={overview} chosen={workout.id} onChoose={onWorkout} />
      {phone ? (
        <>
          <div className="flex flex-col gap-2.5">
            {slide}
            <p className="m-0 text-center text-[13.5px] text-fg-2">
              {workout.focus ? `${workout.focus}: ` : ''}
              {sets}
            </p>
          </div>
          {bar}
          {edit}
        </>
      ) : (
        <>
          {bar}
          <div className="flex items-center gap-5 border-t border-divider pt-5">
            {slide}
            <p className="m-0 min-w-0 flex-1 text-[14px] text-fg-2">
              {count(exercises.length, 'exercício', 'exercícios')}, {sets}
            </p>
            {edit}
          </div>
        </>
      )}
    </Pane>
  )
}

/** Uma ficha por vez. A próxima do rodízio já vem escolhida. */
function Tabs({
  overview: { workouts, next },
  chosen,
  onChoose,
}: {
  overview: WorkoutOverview
  chosen: string
  onChoose: (id: string) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const tab = list.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!list.current || !tab) return
    // Só rola quando a escolhida não cabe: do contrário a primeira ficha ficaria cortada à toa.
    const fits = tab.offsetLeft + tab.offsetWidth <= list.current.clientWidth
    list.current.scrollLeft = fits ? 0 : tab.offsetLeft - 60
  }, [chosen])
  return (
    <div
      ref={list}
      role="group"
      aria-label="Fichas"
      className="relative -mx-4 no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 py-0.5 md:-mx-0.5 md:px-0.5"
    >
      {workouts.map((workout) => (
        <button
          key={workout.id}
          type="button"
          aria-pressed={workout.id === chosen}
          onClick={() => onChoose(workout.id)}
          className="flex min-h-[46px] shrink-0 cursor-pointer items-center gap-[9px] rounded-full border-0 bg-fill px-4 text-[14px] whitespace-nowrap text-fg-2 inset-ring inset-ring-line hover:bg-fill-active focus-visible:shadow-focus! aria-pressed:bg-fill-active aria-pressed:inset-ring-line-strong md:px-[18px]"
        >
          <b className="font-semibold text-fg-1">{workout.name}</b>{' '}
          {workout.focus ? <span className="max-md:hidden">{workout.focus}</span> : null}{' '}
          {workouts.length > 1 && workout.id === next?.id ? (
            <span className="text-[13px] font-semibold text-lume">próximo</span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

type BarProps = {
  workout: Workout
  loads: Load[]
  raised: string[]
  onSelect: (id: string) => void
  onRaise: (exercise: Exercise, kg: number) => void
}

const useTop = (workout: Workout) => useMemo(() => topLoad(workout.exercises.map((e) => e.kg)), [workout])

/** No computador e no tablet: a barra deitada, com os exercícios em colunas. */
function Bar({
  workout,
  loads,
  raised,
  selected,
  max,
  onSelect,
  onRaise,
}: BarProps & { selected?: string; max: number }) {
  const top = useTop(workout)
  return (
    <Barbell
      key={workout.id}
      label={`Exercícios de ${workout.name}`}
      max={max}
      className="mt-1.5 [--alt:128px] [--end:26px] min-[73.75rem]:[--alt:156px] min-[83.1875rem]:[--end:34px]"
      cells={loads.map(({ exercise, raise }, i) => ({
        key: exercise.id,
        node: (
          <>
            <button
              type="button"
              aria-pressed={exercise.id === selected}
              onClick={() => onSelect(exercise.id)}
              className="group/ex hover:bg-item-hover flex w-full cursor-pointer flex-col items-center rounded-[18px] border-0 bg-transparent px-2 pt-0 pb-2.5 text-center text-fg-1 focus-visible:shadow-focus aria-pressed:bg-linear-to-b aria-pressed:from-transparent aria-pressed:from-30% aria-pressed:to-agenda-bar/14"
            >
              <Stack
                exercise={exercise}
                top={top}
                order={raised.includes(exercise.id) ? undefined : i}
                className="gap-[3px] min-[83.1875rem]:gap-1"
                plate={cn(
                  'basis-3 rounded-[5px] min-[83.1875rem]:basis-3.5',
                  raised.includes(exercise.id) && 'animate-thump',
                )}
              />
              <b className="mt-2 max-w-full text-[14px] leading-[1.3] font-semibold break-words group-hover/ex:text-rope-to min-[83.1875rem]:text-[15px]">
                {exercise.name}
              </b>{' '}
              <small className="mt-[3px] text-[13.5px] text-fg-2 tabular">{planLabel(exercise)}</small>
            </button>
            {raise ? (
              <RaiseButton
                exercise={exercise}
                to={raise}
                onRaise={onRaise}
                className="max-[83.1875rem]:px-2.5 max-[83.1875rem]:text-[13px]"
              />
            ) : null}
          </>
        ),
      }))}
    />
  )
}

/** No celular: a barra em pé, com um exercício por linha e as anilhas deitadas. */
function Rack({ workout, loads, raised, onSelect, onRaise }: BarProps) {
  const top = useTop(workout)
  return (
    <ol
      key={workout.id}
      aria-label={`Exercícios de ${workout.name}`}
      className="relative m-0 flex list-none flex-col px-0 pt-4 pb-3.5 [--rack:122px] max-[22.5rem]:[--rack:96px]"
    >
      <i
        aria-hidden="true"
        className="absolute inset-y-0 right-[calc(var(--rack)/2-4px)] w-2 rounded-full metal-side"
      />
      {loads.map(({ exercise, raise }, i) => {
        const many = exercise.sets > 6
        const thump = raised.includes(exercise.id)
        return (
          <li
            key={exercise.id}
            className="grid grid-cols-[minmax(0,1fr)_var(--rack)] items-center border-divider [li+&]:border-t"
          >
            <button
              type="button"
              onClick={() => onSelect(exercise.id)}
              className="min-w-0 cursor-pointer rounded-item border-0 bg-transparent py-3.5 pr-2.5 pl-0 text-left text-fg-1 focus-visible:shadow-focus"
            >
              <b className="block text-[15.5px] leading-[1.3] font-semibold break-words hyphens-auto">
                {exercise.name}
              </b>{' '}
              <small className="text-[13.5px] text-fg-2 tabular">{planLabel(exercise)}</small>
            </button>
            <span
              aria-hidden="true"
              className={cn(
                'relative z-1 flex flex-col items-center py-2.5 [--side:180deg]',
                many ? 'gap-0.5' : 'gap-1',
              )}
            >
              {Array.from({ length: exercise.sets }, (_, set) => (
                <i
                  key={set}
                  className={cn(
                    'block rounded-[4px] plate transition-[width] duration-(--dur-panel) ease-glass',
                    thump ? 'animate-thump' : 'animate-load',
                  )}
                  style={{
                    width: `${plateHeight(exercise.kg, top)}%`,
                    height: many ? Math.max(3, Math.floor(80 / exercise.sets)) : 11,
                    animationDelay: thump ? undefined : `${Math.min(700, (i * 3 + set) * 28)}ms`,
                  }}
                />
              ))}
            </span>
            {raise ? (
              <RaiseButton
                exercise={exercise}
                to={raise}
                onRaise={onRaise}
                className="-mt-2.5 mb-2.5 justify-self-start"
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

/** A barra vazia: a ficha ainda está chegando. */
export function BarLoading() {
  return (
    <div aria-hidden="true" className="relative flex h-[156px] items-center">
      <i className="block h-2.5 w-full rounded-full opacity-50 metal" />
      <i className="absolute left-[13px] h-[34px] w-[9px] rounded-[4px] bg-collar opacity-60" />
      <i className="absolute right-[13px] h-[34px] w-[9px] rounded-[4px] bg-collar opacity-60" />
    </div>
  )
}
