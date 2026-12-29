import { useLayoutEffect, useRef } from 'react'

import { Led, Pane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fullDay, weekdayShort } from '@/lib/dates'
import { spanText } from '@/lib/duration'

import { useBoard } from '../board'
import { busyIn, hasDeadline } from '../free'
import { busyMinutes, type DayItems } from '../items'
import { busyText, type Phrase, weekLabel } from '../words'
import { Said } from './blocks'

type Props = {
  /** As seis semanas, um dia depois do outro. */
  days: DayItems[]
  focus: string
  phrase: Phrase
  /** O que o número não está contando: "sem contar o Google". */
  caveat?: string
  /** Só no computador cabem as seis semanas; no resto, os dias passam de lado. */
  wide: boolean
  loading: boolean
  onWeek: (days: string[]) => void
}

/** Um dia com oito horas marcadas enche a barra. */
const FULL = 480

/** Quanto sobra no dia escolhido e a forma das semanas em volta. */
export function FreeTime({ days, focus, phrase, caveat, wide, loading, onWeek }: Props) {
  const { clock } = useBoard()
  return (
    <Pane
      aria-label="Horas livres"
      className="grid! gap-3.5! max-md:pb-3! xl:grid-cols-[minmax(0,370px)_minmax(0,1fr)] xl:items-center xl:gap-x-6! xl:px-[26px]! xl:pb-[18px]! min-[87.5rem]:grid-cols-[minmax(0,470px)_minmax(0,1fr)] min-[87.5rem]:gap-x-8!"
    >
      {loading ? (
        <div className="flex items-center gap-[22px]">
          <Skeleton className="h-[46px] w-28 md:h-16 md:w-40" />
          <Skeleton className="h-5 w-36" />
        </div>
      ) : (
        <div className="flex items-center gap-[18px] md:gap-[22px]">
          <Led
            text={phrase.led}
            tone={focus === clock.today ? 'lume' : 'cool'}
            className="h-[46px] md:h-16 xl:h-12 min-[87.5rem]:h-16"
          />
          <div className="flex min-w-0 flex-col gap-0.5 md:gap-[5px] xl:max-w-[220px]">
            <p className="m-0 font-display text-[17px] leading-tight font-semibold tracking-[-0.02em] text-balance md:text-[20px]">
              <span className="sr-only">{phrase.led} </span>
              {phrase.title}
            </p>
            <p className="m-0 text-[13.5px] text-balance text-fg-2">{phrase.note}</p>
            {caveat ? <p className="m-0 text-[13px] text-fg-3">{caveat}</p> : null}
          </div>
        </div>
      )}
      {wide ? (
        <Weeks days={days} focus={focus} loading={loading} onWeek={onWeek} />
      ) : (
        <Days days={days} focus={focus} loading={loading} />
      )}
    </Pane>
  )
}

/** As horas marcadas de um dia. O losango avisa que há prazo em aberto. */
function Bar({ day: d, tall, className }: { day: DayItems; tall: number; className?: string }) {
  const { clock } = useBoard()
  const busy = busyMinutes(d)
  const past = d.day < clock.today
  return (
    <i
      aria-hidden="true"
      className={cn(
        'relative block rounded-[5px] transition-[height] duration-(--dur-panel) ease-glass',
        d.day === clock.today
          ? 'bg-lume shadow-lume'
          : busy
            ? past
              ? 'bg-agenda-bar-past'
              : 'bg-agenda-bar'
            : past
              ? 'bg-fg-1/14'
              : 'bg-fg-1/20',
        hasDeadline(d, clock.today) &&
          'before:absolute before:-top-[9px] before:left-1/2 before:size-[5px] before:-translate-x-1/2 before:rotate-45 before:bg-violet-soft',
        className,
      )}
      style={{ height: Math.max(3, Math.min(1, busy / FULL) * tall) }}
    />
  )
}

function Weeks({ days, focus, loading, onWeek }: Pick<Props, 'days' | 'focus' | 'loading' | 'onWeek'>) {
  const { clock } = useBoard()
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7))
  return (
    <div role="group" aria-label="Semanas" className="grid grid-cols-6 gap-1">
      {weeks.map((week) => {
        const keys = week.map((d) => d.day)
        const total = Math.round(busyIn(week))
        return (
          <button
            key={keys[0]}
            type="button"
            aria-pressed={keys.includes(focus)}
            onClick={() => onWeek(keys)}
            className={cn(
              'flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-[18px] border-0 px-1 pt-3 pb-2.5 text-[12.5px] leading-tight focus-visible:shadow-focus min-[87.5rem]:px-1.5',
              keys.includes(focus)
                ? 'bg-fill-active text-fg-1 inset-ring inset-ring-line-strong'
                : 'bg-transparent text-fg-3 hover:bg-hover',
            )}
          >
            <span className="grid h-14 w-full max-w-[104px] grid-cols-7 items-end gap-1">
              {week.map((d) => (
                <Bar key={d.day} day={d} tall={44} />
              ))}
            </span>
            <span className="text-center text-balance">{weekLabel(keys, clock.today)}</span>{' '}
            <b className={cn('font-semibold tabular', keys.includes(focus) ? 'text-fg-1' : 'text-fg-2')}>
              {loading ? '\u00a0' : total ? spanText(total) : 'nada'}
              <span className="sr-only">{loading || total ? '' : ' marcado'}</span>
            </b>
          </button>
        )
      })}
    </div>
  )
}

/** Sete dias por vez; deslizar passa de semana. */
function Days({ days, focus, loading }: Pick<Props, 'days' | 'focus' | 'loading'>) {
  const { clock, focusDay } = useBoard()
  const strip = useRef<HTMLDivElement>(null)
  const place = days.findIndex((d) => d.day === focus)
  const monday = days[Math.floor(Math.max(0, place) / 7) * 7]?.day

  useLayoutEffect(() => {
    const node = strip.current
    const first = node?.firstElementChild as HTMLElement | null | undefined
    const target = node?.querySelector<HTMLElement>(`[data-day="${monday}"]`)
    if (node && first && target) node.scrollLeft = target.offsetLeft - first.offsetLeft
  }, [monday])

  return (
    <div
      ref={strip}
      role="group"
      aria-label="Dias"
      className="relative -mx-2 no-scrollbar grid snap-x snap-mandatory auto-cols-[calc((100%-24px)/7)] grid-flow-col gap-1 overflow-x-auto py-1"
    >
      {days.map((d, i) => {
        const today = d.day === clock.today
        const busy = Math.round(busyMinutes(d))
        return (
          <button
            key={d.day}
            type="button"
            data-day={d.day}
            aria-pressed={d.day === focus}
            aria-current={today ? 'date' : undefined}
            onClick={() => focusDay(d.day)}
            className={cn(
              'flex min-h-[104px] cursor-pointer flex-col items-center justify-end gap-[5px] rounded-card border-0 px-0.5 pt-2 pb-[9px] text-[12.5px] focus-visible:shadow-focus',
              i % 7 === 0 && 'snap-start',
              d.day === focus ? 'bg-fill-active inset-ring inset-ring-line-strong' : 'bg-transparent',
              today ? 'text-lume' : 'text-fg-3',
            )}
          >
            <Bar day={d} tall={34} className="mb-[3px] w-[min(20px,50%)]" />
            <span>
              <Said>{fullDay(d.day)}:</Said> {today ? 'hoje' : weekdayShort(d.day)}
            </span>{' '}
            <span
              className={cn(
                'font-display text-[17px] leading-tight font-semibold tabular',
                today ? 'text-lume' : d.day < clock.today ? 'text-fg-2' : 'text-fg-1',
              )}
            >
              {Number(d.day.slice(8))}
            </span>{' '}
            {loading ? null : <Said>{busy ? busyText(busy) : 'nada marcado'}</Said>}
          </button>
        )
      })}
    </div>
  )
}
