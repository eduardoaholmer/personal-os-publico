import { useId, useRef, useState } from 'react'

import { cn } from '@/lib/cn'
import { daysBetween, weekdayShort } from '@/lib/dates'
import { useWidth } from '@/lib/useWidth'

import { type Decision, decisionDay, isOpen, limitText } from '../decisions'
import { type Clock, type ProjectView, withDay } from '../overview'
import { firstOver, type Leg, legsOf, paceOf } from '../pace'
import {
  type Fork,
  forkWidth,
  halfAt,
  type Mark,
  marksOf,
  milestoneDay,
  onRoad,
  placeForks,
  type Road as RoadSpan,
  roadDay,
  roadOf,
  roadShape,
  weekMarks,
} from '../road'
import { type Milestone } from '../types'
import { useNamePlaces, usePinDrag } from '../usePins'
import { awayText, count, dateText } from '../words'
import { LegAction, LegBar, PaceCard, VerdictText } from './pace'
import { Diamond, type DiamondTone, TextLink } from './parts'

export type RoadmapProps = {
  view: ProjectView
  decisions: Decision[]
  clock: Clock
  /** O marco do filtro: as tarefas dele acendem na estrada. */
  chosen: string | null
  onOpen: (milestone: Milestone, from: HTMLElement) => void
  onAdd: (from: HTMLElement) => void
  onMove: (milestone: Milestone, day: string) => void
  onFinish: (milestone: Milestone, open: number) => void
  onDecisions: () => void
}

/** O meio da estrada, em px do alto. Em cima ficam os marcos; embaixo, as decisões. */
const AXIS = 158
/** Cada andar de decisões. */
const LEVEL = 52

/** A estrada inteira, com cada marco comparado ao ritmo embaixo. */
export function Road(props: RoadmapProps) {
  const { view, decisions, clock, chosen, onOpen, onAdd, onMove, onFinish, onDecisions } = props
  const rail = useRef<HTMLDivElement>(null)
  // Sem medida (o primeiro instante), uma largura comum serve para distribuir os nomes.
  const width = useWidth(rail) || 1000
  const [over, setOver] = useState<string | null>(null)
  const lit = over ?? chosen

  const pace = paceOf(view.tasks, clock)
  const road = roadOf(
    view,
    [firstOver(legsOf(view, pace, clock))?.ready ?? null, ...decisions.map((d) => decisionDay(d, clock))],
    clock,
  )
  const { drag, start } = usePinDrag((from, dx) => roadDay(road, from, dx, width, clock.today), onMove)
  useNamePlaces(rail)

  // Arrastando, a estrada fica parada e o resto já responde: a previsão, os cartões, o que cabe.
  const live = drag ? withDay(view, drag) : view
  const legs = legsOf(live, pace, clock)
  const late = firstOver(legs)
  const marks = marksOf(view.tasks, road, clock)
  const stops = marks.map((mark) => daysBetween(road.from, mark.day))

  const shown = decisions.filter((d) => {
    const day = decisionDay(d, clock)
    return day >= road.from && day <= road.to
  })
  const forks = placeForks(
    shown.map((d) => ({
      id: d.id,
      x: (onRoad(road, decisionDay(d, clock)) / 100) * width,
      width: forkWidth(leadOf(d, clock.today), headOf(d)),
      open: isOpen(d),
    })),
    width,
  )
  const byId = new Map(decisions.map((d) => [d.id, d]))
  const left = decisions.length - forks.length
  const levels = Math.max(0, ...forks.map((fork) => fork.level + 1))
  const height = AXIS + 72 + levels * LEVEL + 30
  const most = Math.max(1, ...legs.map((leg) => Math.max(leg.room ?? 0, leg.needs ?? 0)))

  return (
    <>
      <div ref={rail} className="relative mx-[26px]" style={{ height }}>
        {weekMarks(road, clock.today, width).map(({ day, left: at }) => (
          <i
            key={day}
            aria-hidden="true"
            className="absolute top-0 bottom-[30px] w-px bg-divider"
            style={{ left: `${at}%` }}
          >
            <span className="absolute top-[calc(100%+7px)] left-0 -translate-x-1/2 text-[12.5px] leading-tight whitespace-nowrap text-fg-3 not-italic tabular">
              {dateText(day, clock.today)}
            </span>
          </i>
        ))}
        <Surface road={road} stops={stops} height={height} today={clock.today} />
        <i
          aria-hidden="true"
          className="absolute top-[30px] z-1 -ml-px w-0.5 rounded-full bg-lume shadow-lume"
          style={{ left: `${onRoad(road, clock.today)}%`, height: AXIS + 32 }}
        >
          <span className="absolute bottom-[calc(100%+3px)] left-1/2 -translate-x-1/2 text-[12.5px] leading-tight font-semibold text-lume not-italic">
            hoje
          </span>
        </i>
        {marks.map((mark) => (
          <TaskMark key={mark.id} mark={mark} dim={lit !== null && lit !== (mark.milestone ?? 'none')} />
        ))}
        {late ? <Forecast leg={late} road={road} stops={stops} today={clock.today} /> : null}
        {live.milestones.map((milestone) => {
          const day = milestoneDay(milestone, clock.timeZone)
          if (!day || day < road.from || day > road.to) return null
          return (
            <Pin
              key={milestone.id}
              milestone={milestone}
              day={day}
              left={onRoad(road, day)}
              next={milestone.id === live.nextMilestone?.id}
              dragged={drag?.id === milestone.id}
              today={clock.today}
              onLight={setOver}
              onGrab={(event) => start(event, milestone, day)}
              onOpen={(from) => onOpen(milestone, from)}
            />
          )
        })}
        {forks.map((fork) => {
          const decision = byId.get(fork.id)
          return decision ? (
            <DecisionFork
              key={fork.id}
              fork={fork}
              decision={decision}
              width={width}
              half={halfAt(stops, (fork.x / width) * road.days)}
              today={clock.today}
              onOpen={onDecisions}
            />
          ) : null
        })}
      </div>
      {left > 0 ? (
        <div className="flex justify-end px-[26px] pb-1">
          <TextLink onClick={onDecisions}>Mais {count(left, 'decisão', 'decisões')}</TextLink>
        </div>
      ) : null}
      <div className="grid grid-cols-[200px_minmax(0,1fr)] overflow-clip border-t border-divider min-[83.25rem]:grid-cols-[228px_minmax(0,1fr)]">
        <PaceCard pace={pace} className={card} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] min-[83.25rem]:grid-cols-[repeat(auto-fit,minmax(270px,1fr))]">
          {legs.map((leg) => (
            <div
              key={leg.milestone.id}
              className={card}
              onPointerEnter={() => setOver(leg.milestone.id)}
              onPointerLeave={() => setOver(null)}
            >
              <h3 className="m-0 flex items-baseline gap-[9px] font-display text-[15.5px] leading-snug font-semibold tracking-[-0.015em]">
                <span className="min-w-0 wrap-anywhere">{leg.milestone.name}</span>{' '}
                <span className="ml-auto shrink-0 font-sans text-[13px] font-medium tracking-normal text-fg-2 tabular">
                  {leg.milestone.due_on ? dateText(leg.milestone.due_on, clock.today) : 'sem data'}
                </span>
              </h3>
              <LegBar leg={leg} most={most} />
              <VerdictText leg={leg} />
              <LegAction
                leg={leg}
                clock={clock}
                onMove={({ milestone }, day) => onMove(milestone, day)}
                onFinish={({ milestone, open }) => onFinish(milestone, open)}
              />
            </div>
          ))}
          {legs.length ? null : (
            <div className={card}>
              <h3 className="m-0 font-display text-[15.5px] leading-snug font-semibold tracking-[-0.015em]">
                Todos os marcos feitos
              </h3>
              <p className="m-0 text-[13.5px] leading-normal text-fg-2">
                Crie o próximo marco para continuar a estrada.
              </p>
              <TextLink onClick={(event) => onAdd(event.currentTarget)}>Criar marco</TextLink>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

const card =
  '-mt-px -ml-px flex min-w-0 flex-col gap-2.5 border-t border-l border-divider px-5 pt-[18px] pb-4 min-[83.25rem]:px-6 min-[83.25rem]:pt-5'

const leadOf = (d: Decision, today: string) =>
  isOpen(d) ? `? ${limitText(d.due_on, today)?.text.replace(/^! /, '') ?? 'Decidir'}` : d.question
const headOf = (d: Decision) => (isOpen(d) ? d.question : (d.choice ?? ''))

/** Cheia no que passou, só o contorno no que vem. */
function Surface({
  road,
  stops,
  height,
  today,
}: {
  road: RoadSpan
  stops: number[]
  height: number
  today: string
}) {
  const id = useId()
  const shape = roadShape(stops, road.days, AXIS)
  const now = onRoad(road, today) * 10
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 1000 ${height}`}
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
    >
      <defs>
        <linearGradient id={`${id}-cor`} gradientUnits="userSpaceOnUse" x1="0" x2={now} y1="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--road-past-1)' }} />
          <stop offset="1" style={{ stopColor: 'var(--road-past-2)' }} />
        </linearGradient>
        <clipPath id={`${id}-foi`}>
          <rect x="0" y="0" width={now} height={height} />
        </clipPath>
        <clipPath id={`${id}-vem`}>
          <rect x={now} y="0" width={1000 - now} height={height} />
        </clipPath>
      </defs>
      <path d={shape} fill={`url(#${id}-cor)`} clipPath={`url(#${id}-foi)`} />
      <path
        d={shape}
        clipPath={`url(#${id}-vem)`}
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.2"
        strokeDasharray="4 4"
        style={{ fill: 'var(--road-ahead)', stroke: 'var(--road-line)' }}
      />
    </svg>
  )
}

const TaskMark = ({ mark, dim }: { mark: Mark; dim: boolean }) => (
  <i
    aria-hidden="true"
    title={mark.title}
    className={cn(
      'absolute -ml-[2.5px] w-[5px] rounded-[4px] transition-opacity',
      mark.kind === 'done'
        ? 'bg-road-done'
        : mark.kind === 'late'
          ? 'bg-danger-soft'
          : 'bg-road-hole inset-ring-[1.4px] inset-ring-tick-line',
      dim && 'opacity-[0.22]',
    )}
    style={{ left: `${mark.left}%`, top: AXIS + mark.y - mark.height / 2, height: mark.height }}
  />
)

/** Onde o marco cairia no ritmo de agora. Só um aviso: a data continua a que a pessoa pôs. */
function Forecast({
  leg,
  road,
  stops,
  today,
}: {
  leg: Leg & { ready: string }
  road: RoadSpan
  stops: number[]
  today: string
}) {
  const { due_on } = leg.milestone
  if (!due_on || leg.ready > road.to) return null
  const from = onRoad(road, due_on < today ? today : due_on)
  const to = onRoad(road, leg.ready)
  const half = halfAt(stops, daysBetween(road.from, leg.ready))
  // Onde a estrada é larga, embaixo já é lugar das decisões.
  const top = half > 36 ? AXIS - half - 25 : AXIS + half + 6
  return (
    <div aria-hidden="true">
      <i
        className="absolute z-1 h-0.5 forecast"
        style={{ left: `${from}%`, width: `${to - from}%`, top: AXIS - 1 }}
      />
      <i
        className="absolute z-2 -mt-[8.5px] -ml-[8.5px] size-[17px] rotate-45 rounded-[4px] border-2 border-dashed border-warning-fg bg-road-ring"
        style={{ left: `${to}%`, top: AXIS }}
      />
      <span
        className="absolute z-2 -translate-x-1/2 text-[12.5px] leading-snug font-medium whitespace-nowrap text-warning-fg tabular halo"
        style={{ left: `clamp(64px, ${to}%, calc(100% - 64px))`, top }}
      >
        no seu ritmo, {dateText(leg.ready, today)}
      </span>
    </div>
  )
}

/** O marco em cima da estrada: toque abre; com o mouse, arrasta até outra data. */
function Pin({
  milestone,
  day,
  left,
  next,
  dragged,
  today,
  onLight,
  onGrab,
  onOpen,
}: {
  milestone: Milestone
  day: string
  left: number
  next: boolean
  dragged: boolean
  today: string
  onLight: (id: string | null) => void
  onGrab: (event: React.PointerEvent<HTMLElement>) => void
  onOpen: (from: HTMLElement) => void
}) {
  const done = Boolean(milestone.completed_at)
  const late = !done && day < today
  const tone: DiamondTone = done ? 'done' : late ? 'late' : next ? 'next' : 'open'
  return (
    <button
      type="button"
      data-pin={milestone.id}
      onPointerDown={done ? undefined : onGrab}
      onPointerEnter={() => onLight(milestone.id)}
      onPointerLeave={() => onLight(null)}
      onClick={(event) => onOpen(event.currentTarget)}
      style={{ left: `${left}%`, top: AXIS - 22 }}
      className={cn(
        'group/pin absolute -ml-[22px] grid size-11 place-items-center rounded-control border-0 bg-transparent p-0 text-center text-[12.5px] leading-[1.35] text-fg-3 focus-visible:shadow-focus',
        done ? 'z-3 cursor-pointer' : dragged ? 'z-20 cursor-grabbing' : 'z-3 cursor-grab',
      )}
    >
      <i
        aria-hidden="true"
        className={cn('absolute bottom-[30px] left-1/2 w-px', done ? 'stem-done' : 'stem')}
        style={{ height: AXIS - 78 }}
      />
      <Diamond
        tone={tone}
        className={cn(
          'relative size-[15px]! rounded-[3px]! outline-4 outline-road-ring transition-transform group-hover/pin:scale-115',
          tone === 'open' && 'bg-road-ring inset-ring-2!',
          tone === 'next' && 'shadow-pin',
        )}
      />
      <span
        data-name
        data-center={left}
        data-done={done ? '' : undefined}
        className="absolute left-1/2 z-1 flex flex-col transition-none halo"
        style={{ bottom: AXIS - 44 }}
      >
        <b className={cn('truncate text-[14.5px] font-semibold', done ? 'text-fg-2' : 'text-fg-1')}>
          {milestone.name}
        </b>{' '}
        <span className={cn('truncate tabular', late && 'font-semibold text-danger-soft')}>
          {done ? '✓ ' : late ? '! ' : ''}
          {dateText(day, today)}
          {done || late ? null : `, ${awayText(day, today)}`}
        </span>
      </span>
      {dragged ? (
        <span className="absolute top-[46px] left-1/2 z-1 -translate-x-1/2 rounded-full bg-violet-soft px-[11px] py-[5px] text-[12.5px] font-bold whitespace-nowrap text-bg tabular">
          {weekdayShort(day)}, {dateText(day, today)}
        </span>
      ) : null}
    </button>
  )
}

/** A decisão pendurada no dia dela: a linha sai da estrada, e o ramo que não foi fica curto. */
function DecisionFork({
  fork,
  decision,
  width,
  half,
  today,
  onOpen,
}: {
  fork: Fork
  decision: Decision
  width: number
  half: number
  today: string
  onOpen: () => void
}) {
  const open = isOpen(decision)
  const late = limitText(decision.due_on, today)?.late
  const { x, level, toLeft } = fork
  const line = 68 + level * LEVEL - half
  const color = open ? 'var(--violet-soft)' : 'var(--agenda-bar)'
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        left: `${((toLeft ? x - fork.width : x) / width) * 100}%`,
        width: fork.width,
        top: AXIS + 66 + level * LEVEL,
      }}
      className={cn(
        'group absolute z-1 flex min-h-11 cursor-pointer items-center rounded-item border-0 bg-transparent p-0 text-[12.5px] leading-[1.35] text-fg-3 focus-visible:shadow-focus',
        toLeft ? 'justify-end text-right' : 'text-left',
      )}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 30 ${line}`}
        width="30"
        height={line}
        fill="none"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={cn(
          'pointer-events-none absolute bottom-5 overflow-visible',
          toLeft ? '-right-3.5 -scale-x-100' : '-left-3.5',
        )}
      >
        <path
          d={`M14 0V${line - 10}q0 8 8 8h4`}
          strokeDasharray={open ? '4 4' : undefined}
          style={{ stroke: color }}
        />
        <path
          d="M14 4v6q0 8 -7 8"
          strokeDasharray={open ? '4 4' : undefined}
          style={{ stroke: open ? color : 'var(--branch-off)' }}
        />
        <circle cx="5" cy="18" r="2.6" style={{ fill: open ? color : 'var(--branch-off)' }} />
      </svg>
      <span className={cn('min-w-0', toLeft ? 'mr-4' : 'ml-4')}>
        <span
          className={cn(
            'block truncate halo',
            open && 'font-semibold',
            open && (late ? 'text-danger-soft' : 'text-violet-soft'),
          )}
        >
          {leadOf(decision, today)}
        </span>{' '}
        <b className="block truncate text-[13.5px] font-semibold text-fg-1 halo">{headOf(decision)}</b>
      </span>
    </button>
  )
}
