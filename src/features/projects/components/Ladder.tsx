import { cn } from '@/lib/cn'

import { type Decision, decisionDay, isOpen, limitText } from '../decisions'
import { type Clock } from '../overview'
import { type Leg, legsOf, paceOf } from '../pace'
import { milestoneDay, rungsOf } from '../road'
import { type Milestone } from '../types'
import { count, dateText } from '../words'
import { ForkGlyph } from './forks'
import { LegAction, PaceCard, VerdictText } from './pace'
import { Diamond } from './parts'
import { type RoadmapProps } from './Road'

type Step = { day: string } & (
  { kind: 'milestone'; milestone: Milestone } | { kind: 'decision'; decision: Decision }
)

/** No celular e no tablet a estrada desce: um degrau por tarefa, com hoje no meio do caminho. */
export function Ladder({ view, decisions, clock, onOpen, onMove, onFinish, onDecisions }: RoadmapProps) {
  const pace = paceOf(view.tasks, clock)
  const legs = legsOf(view, pace, clock)
  const steps: Step[] = [
    // No mesmo dia, a decisão vem antes do marco.
    ...decisions.map((decision) => ({
      kind: 'decision' as const,
      decision,
      day: decisionDay(decision, clock),
    })),
    ...view.milestones.map((milestone) => ({
      kind: 'milestone' as const,
      milestone,
      // Sem data, fica no fim.
      day: milestoneDay(milestone, clock.timeZone) ?? '9999',
    })),
  ].sort((a, b) => a.day.localeCompare(b.day))
  const past = steps.filter((step) => isPast(step))
  const ahead = steps.filter((step) => !isPast(step))
  const row = (step: Step) =>
    step.kind === 'decision' ? (
      <DecisionStep
        key={step.decision.id}
        decision={step.decision}
        today={clock.today}
        onOpen={onDecisions}
      />
    ) : (
      <MilestoneStep
        key={step.milestone.id}
        milestone={step.milestone}
        rungs={rungsOf(
          view.tasks.filter((t) => t.milestone_id === step.milestone.id),
          clock,
        )}
        total={view.tasks.filter((t) => t.milestone_id === step.milestone.id).length}
        leg={legs.find((leg) => leg.milestone.id === step.milestone.id)}
        next={step.milestone.id === view.nextMilestone?.id}
        clock={clock}
        onOpen={(from) => onOpen(step.milestone, from)}
        onMove={onMove}
        onFinish={onFinish}
      />
    )
  return (
    <>
      <ol
        aria-label="Do começo do projeto ao último marco"
        className="m-0 flex list-none flex-col px-[18px] pt-[18px] pb-2 md:px-[22px]"
      >
        {past.map(row)}
        <li className={rowClass}>
          <span aria-hidden="true" className={cn(lane, 'min-h-[34px] justify-center py-0! ladder')}>
            <i className="h-[3px] w-[58px] rounded-full bg-lume shadow-lume" />
          </span>
          <span className="self-center text-[13.5px] font-semibold text-lume">hoje</span>
        </li>
        {ahead.map(row)}
      </ol>
      <PaceCard
        pace={pace}
        className="grid grid-cols-[minmax(0,1fr)_128px] items-center gap-x-5 gap-y-1 border-t border-divider px-[18px] pt-4 pb-[18px] md:px-[22px]"
      />
    </>
  )
}

const isPast = (step: Step) =>
  step.kind === 'decision' ? !isOpen(step.decision) : Boolean(step.milestone.completed_at)

const rowClass = 'group/step grid grid-cols-[44px_minmax(0,1fr)] gap-4'
const lane =
  'relative flex flex-col items-center gap-1.5 py-[9px] group-first/step:rounded-t-[14px] group-last/step:rounded-b-[14px]'

function MilestoneStep({
  milestone,
  rungs,
  total,
  leg,
  next,
  clock,
  onOpen,
  onMove,
  onFinish,
}: {
  milestone: Milestone
  rungs: ReturnType<typeof rungsOf>
  total: number
  leg: Leg | undefined
  next: boolean
  clock: Clock
  onOpen: (from: HTMLElement) => void
  onMove: (milestone: Milestone, day: string) => void
  onFinish: (milestone: Milestone, open: number) => void
}) {
  const day = milestoneDay(milestone, clock.timeZone)
  const done = !leg
  const late = Boolean(leg?.late)
  return (
    <li className={rowClass}>
      <span aria-hidden="true" className={cn(lane, done ? 'ladder-past' : 'ladder')}>
        {rungs.map((kind, i) => (
          <i
            key={i}
            className={cn(
              'h-[5px] w-6 shrink-0 rounded-[4px]',
              kind === 'done'
                ? 'bg-road-done'
                : kind === 'late'
                  ? 'bg-danger-soft'
                  : 'inset-ring-[1.3px] inset-ring-tick-line',
            )}
          />
        ))}
        <span className="mt-auto grid h-[26px] shrink-0 place-items-center">
          <Diamond
            tone={done ? 'done' : late ? 'late' : next ? 'next' : 'open'}
            className={cn(
              'size-3.5! rounded-[3px]! outline-4 outline-agenda-tray',
              !done && !late && !next && 'bg-agenda-tray inset-ring-2!',
            )}
          />
        </span>
      </span>
      <div className="flex min-w-0 flex-col justify-end gap-[5px] pt-2.5 pb-[11px] text-[13.5px] leading-normal text-fg-2">
        <h3 className="m-0">
          <button
            type="button"
            data-pin={milestone.id}
            onClick={(event) => onOpen(event.currentTarget)}
            className={cn(
              '-mx-1.5 -my-2 min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-1.5 text-left font-display text-[16px] leading-tight font-semibold tracking-[-0.015em] wrap-anywhere focus-visible:shadow-focus',
              done ? 'text-fg-2' : 'text-fg-1',
            )}
          >
            {milestone.name}
          </button>
        </h3>
        {leg ? (
          <>
            <VerdictText
              leg={leg}
              lead={leg.room === null ? null : `${dateText(day as string, clock.today)}. `}
            />
            <LegAction
              leg={leg}
              clock={clock}
              onMove={(_, to) => onMove(milestone, to)}
              onFinish={({ open }) => onFinish(milestone, open)}
            />
          </>
        ) : (
          <p className="m-0 tabular">
            ✓ {day ? dateText(day, clock.today) : ''} ·{' '}
            {total ? count(total, 'tarefa', 'tarefas') : 'sem tarefas'}
          </p>
        )}
      </div>
    </li>
  )
}

function DecisionStep({
  decision,
  today,
  onOpen,
}: {
  decision: Decision
  today: string
  onOpen: () => void
}) {
  const open = isOpen(decision)
  const limit = limitText(decision.due_on, today)
  return (
    <li className={rowClass}>
      <span aria-hidden="true" className={cn(lane, open ? 'ladder' : 'ladder-past')} />
      <button
        type="button"
        onClick={onOpen}
        className="-mx-1.5 flex min-h-11 cursor-pointer items-start gap-2.5 rounded-item border-0 bg-transparent px-1.5 py-1 text-left text-[13px] leading-snug text-fg-3 hover:bg-hover focus-visible:shadow-focus"
      >
        <ForkGlyph open={open} className="mt-1" />
        <span className="min-w-0 wrap-anywhere">
          {open ? (
            <span className={cn('font-semibold', limit?.late ? 'text-danger-soft' : 'text-violet-soft')}>
              {limit?.late ? limit.text : `? ${limit?.text ?? 'Decidir'}`}
            </span>
          ) : (
            decision.question
          )}{' '}
          <b className="block text-[13.5px] font-semibold text-fg-1">
            {open ? decision.question : decision.choice}
          </b>
        </span>
      </button>
    </li>
  )
}
