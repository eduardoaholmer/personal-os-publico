import { useRef } from 'react'

import { IconChevronRight } from '@/components/ui'
import { cn } from '@/lib/cn'
import { daysBetween, localDateKey, weekdayShort } from '@/lib/dates'

import { type Clock, type ProjectView } from '../overview'
import { AHEAD, AHEAD_MINI, draggedDay, placeOf, ticksOf } from '../track'
import { type Milestone } from '../types'
import { useNamePlaces, usePinDrag } from '../usePins'
import { awayText, dateText } from '../words'
import { Diamond, type DiamondTone } from './parts'

type Pin = { milestone: Milestone; day: string; left: number; tone: DiamondTone }

/** Os marcos que cabem na janela. O atrasado de muito tempo fica preso na borda, para não sumir. */
function pinsOf(
  { milestones, nextMilestone }: ProjectView,
  { today, timeZone }: Clock,
  ahead: number,
): Pin[] {
  return milestones.flatMap((milestone): Pin[] => {
    const day = milestone.completed_at
      ? localDateKey(new Date(milestone.completed_at), timeZone)
      : milestone.due_on
    if (!day) return []
    const left = placeOf(day, today, ahead)
    if (left > 100 || (left < 0 && milestone.completed_at)) return []
    const late = daysBetween(today, day) < 0
    const tone = milestone.completed_at
      ? 'done'
      : late
        ? 'late'
        : milestone.id === nextMilestone?.id
          ? 'next'
          : 'open'
    return [{ milestone, day, left: Math.max(1.5, left), tone }]
  })
}

/** O trilho: o que passou, o trecho parado, o que falta até o próximo marco e um traço por tarefa. */
function Rail({
  view,
  clock,
  ahead,
  first,
  mini,
}: {
  view: ProjectView
  clock: Clock
  ahead: number
  first: boolean
  mini: boolean
}) {
  const { today } = clock
  const now = placeOf(today, today, ahead)
  const at = (day: string) => Math.min(100, Math.max(0, placeOf(day, today, ahead)))
  const last = view.milestones.reduce((max, m) => (m.due_on && m.due_on > max ? m.due_on : max), today)
  const next = view.nextMilestone?.due_on
  const line = cn('absolute h-[3px] rounded-full', mini ? 'top-[25px]' : 'top-[50px]')
  const span = (from: number, to: number) => ({ left: `${from}%`, width: `${to - from}%` })
  return (
    <div aria-hidden="true">
      <i className={cn(line, 'rail-past')} style={span(0, now)} />
      {view.quietDays ? (
        <i className={cn(line, 'rounded-none! rail-quiet')} style={span(at(view.lastNews), now)} />
      ) : null}
      {last > today ? <i className={cn(line, 'bg-rail')} style={span(now, at(last))} /> : null}
      {next && next > today ? (
        <i className={cn(line, first ? 'rail-now' : 'bg-rail-next')} style={span(now, at(next))} />
      ) : null}
      {ticksOf(view.tasks, clock, ahead).map((tick) => (
        <TickMark
          key={tick.id}
          kind={tick.kind}
          className={cn('absolute', mini ? 'top-1' : 'top-[27px]')}
          style={{ left: `calc(${tick.left}% + ${tick.index * 6 - 2}px)` }}
        />
      ))}
    </div>
  )
}

export const TickMark = ({
  kind,
  className,
  style,
}: {
  kind: 'done' | 'open' | 'late'
  className?: string
  style?: React.CSSProperties
}) => (
  <i
    aria-hidden="true"
    style={style}
    className={cn(
      'block h-4 w-1 shrink-0 rounded-full',
      kind === 'done'
        ? 'bg-agenda-bar'
        : kind === 'late'
          ? 'bg-danger-soft'
          : 'inset-ring inset-ring-tick-line',
      className,
    )}
  />
)

const MINI_SIZE = 'absolute top-[22px] -ml-[4.5px]'

/** A linha em miniatura, para o cartão do celular. Só desenho: o texto do cartão diz o mesmo. */
export function MiniTrack({ view, clock, first }: { view: ProjectView; clock: Clock; first: boolean }) {
  return (
    <div aria-hidden="true" className="relative my-1 h-[38px]">
      <Rail view={view} clock={clock} ahead={AHEAD_MINI} first={first} mini />
      <i
        className="absolute top-0 -ml-px h-9 w-0.5 rounded-full bg-lume shadow-lume"
        style={{ left: `${placeOf(clock.today, clock.today, AHEAD_MINI)}%` }}
      />
      {pinsOf(view, clock, AHEAD_MINI).map((pin) => (
        <span key={pin.milestone.id} className={MINI_SIZE} style={{ left: `${pin.left}%` }}>
          <Diamond tone={pin.tone} />
        </span>
      ))}
    </div>
  )
}

/** O projeto como ficaria se o marco fosse solto agora: a linha acompanha o losango. */
function withDay(view: ProjectView, { id, day }: { id: string; day: string }): ProjectView {
  const moved = (m: Milestone) => (m.id === id ? { ...m, due_on: day } : m)
  return {
    ...view,
    milestones: view.milestones.map(moved),
    nextMilestone: view.nextMilestone && moved(view.nextMilestone),
  }
}

type TrackProps = {
  view: ProjectView
  clock: Clock
  /** O primeiro da lista: o caminho dele até o marco é o "agora" da tela. */
  first: boolean
  onOpen: (milestone: Milestone, from: HTMLElement) => void
  onMove: (milestone: Milestone, day: string) => void
}

/** A linha de um projeto. O losango abre o marco e, com o mouse, se arrasta até outra data. */
export function Track({ view, clock, first, onOpen, onMove }: TrackProps) {
  const rail = useRef<HTMLDivElement>(null)
  const { drag, start } = usePinDrag(
    (from, dx) => draggedDay(from, dx, rail.current?.clientWidth ?? 0, { today: clock.today, ahead: AHEAD }),
    onMove,
  )
  useNamePlaces(rail)

  const live = drag ? withDay(view, drag) : view
  const pins = pinsOf(live, clock, AHEAD)
  const open = pins.filter((pin) => pin.tone !== 'done')
  const beyond = open.length ? undefined : live.nextMilestone

  return (
    <div ref={rail} className="pointer-events-none relative h-28">
      <Rail view={live} clock={clock} ahead={AHEAD} first={first} mini={false} />
      {pins
        .filter((pin) => pin.tone === 'done')
        .map((pin) => (
          <span
            key={pin.milestone.id}
            className="absolute top-[47px] -ml-[4.5px]"
            style={{ left: `${pin.left}%` }}
          >
            <Diamond tone="done" />
          </span>
        ))}
      {open.map((pin) => {
        const { day, left } = pin
        const dragged = drag?.id === pin.milestone.id
        const late = day < clock.today
        return (
          <button
            key={pin.milestone.id}
            type="button"
            data-pin={pin.milestone.id}
            title={dragged ? undefined : `${pin.milestone.name}, ${awayText(day, clock.today)}`}
            onPointerDown={(event) => start(event, pin.milestone, day)}
            onClick={(event) => onOpen(pin.milestone, event.currentTarget)}
            style={{ left: `${left}%` }}
            className={cn(
              'group/pin pointer-events-auto absolute top-[29px] -ml-[22px] grid size-11 place-items-center rounded-control border-0 bg-transparent p-0 text-center text-[12.5px] leading-[1.35] text-fg-3 focus-visible:shadow-focus',
              dragged ? 'z-20 cursor-grabbing' : 'z-10 cursor-grab',
            )}
          >
            <Diamond
              tone={pin.tone}
              className={cn(
                'size-[13px]! rounded-[3px]! transition-transform group-hover/pin:scale-125',
                pin.tone === 'open' && 'bg-agenda-tray inset-ring-2!',
                pin.tone === 'next' && 'shadow-pin',
              )}
            />
            <span
              data-name
              data-center={left}
              className="absolute top-9 left-1/2 flex flex-col transition-none halo"
            >
              <b className="truncate text-[13px] font-semibold text-fg-1">{pin.milestone.name}</b>{' '}
              <span
                className={cn(
                  'truncate tabular',
                  dragged && 'invisible',
                  late && 'font-semibold text-danger-soft',
                )}
              >
                {late ? '! ' : ''}
                {dateText(day, clock.today)}
                <span className="sr-only">, {awayText(day, clock.today)}</span>
              </span>
            </span>
            {dragged ? (
              <span className="absolute bottom-[42px] left-1/2 -translate-x-1/2 rounded-full bg-violet-soft px-[11px] py-[5px] text-[12.5px] font-bold whitespace-nowrap text-bg tabular">
                {weekdayShort(day)}, {dateText(day, clock.today)}
              </span>
            ) : null}
          </button>
        )
      })}
      {beyond ? (
        <button
          type="button"
          data-pin={beyond.id}
          onClick={(event) => onOpen(beyond, event.currentTarget)}
          className="pointer-events-auto absolute top-[56px] right-0 flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-item border-0 bg-transparent px-1 text-[12.5px] text-fg-3 hover:text-fg-1 focus-visible:shadow-focus"
        >
          <span className="truncate">
            {beyond.name}, {beyond.due_on ? dateText(beyond.due_on, clock.today) : 'sem data'}
          </span>
          <IconChevronRight size={14} />
        </button>
      ) : null}
    </div>
  )
}
