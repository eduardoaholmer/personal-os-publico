import { IconPlus, Pane } from '@/components/ui'
import { isLate, type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { localDateKey } from '@/lib/dates'

import { type Marked, tasksIn } from '../columns'
import { type Clock, type ProjectView } from '../overview'
import { type Milestone } from '../types'
import { awayText, count, dateText, projectHeadline } from '../words'
import { Headline, RemainingText } from './parts'

type Props = {
  view: ProjectView
  clock: Clock
  marked: Marked
  onMark: (marked: Marked) => void
  /** No computador os feitos vêm antes, na ordem do tempo; no celular, o que falta vem primeiro. */
  wide: boolean
  onAdd: (from: HTMLElement) => void
}

/** Quanto falta e os marcos lado a lado: cada um com um traço por tarefa, e filtrando o quadro. */
export function ProjectHero({ view, clock, marked, onMark, wide, onAdd }: Props) {
  const { milestones, tasks } = view
  const { said, note } = projectHeadline(
    view,
    milestones.find((m) => m.id === marked),
    clock,
  )
  const ids = new Set(milestones.map((m) => m.id))
  const loose = milestones.length ? tasksIn(tasks, 'none', ids) : []
  const ordered = wide
    ? milestones
    : [...milestones.filter((m) => !m.completed_at), ...milestones.filter((m) => m.completed_at)]
  return (
    <Pane
      aria-label="Marcos"
      className="grid! grid-cols-[minmax(0,1fr)] items-center gap-3! pt-[18px]! pr-0! pb-2.5! pl-[18px]! md:gap-4! md:pt-5! md:pr-[18px]! md:pb-3.5! md:pl-[22px]! min-[83.25rem]:grid-cols-[minmax(0,300px)_minmax(0,1fr)] min-[83.25rem]:gap-5! min-[83.25rem]:py-[18px]! min-[83.25rem]:pl-[26px]!"
    >
      <div className="pr-[18px] md:pr-0">
        <Headline said={said}>
          <RemainingText left={note} />
        </Headline>
      </div>
      <div
        role="group"
        aria-label="Filtrar o quadro por marco"
        className="relative -ml-2.5 no-scrollbar flex items-stretch gap-0.5 overflow-x-auto py-1 pr-3 pl-1 md:-ml-3 md:pr-1 min-[83.25rem]:ml-0 min-[83.25rem]:gap-1"
      >
        <Stage pressed={marked === 'all'} onClick={() => onMark('all')} className="w-[66px] shrink-0">
          <span className="flex h-[17px] items-center font-display text-[24px] leading-none font-semibold text-fg-1 tabular">
            {tasks.length}
          </span>{' '}
          <b className="mt-[7px] text-[13.5px] font-semibold text-fg-1">Tudo</b>
        </Stage>
        {ordered.map((milestone) => (
          <MilestoneStage
            key={milestone.id}
            milestone={milestone}
            tasks={tasks.filter((t) => t.milestone_id === milestone.id)}
            next={milestone.id === view.nextMilestone?.id}
            clock={clock}
            pressed={marked === milestone.id}
            onClick={() => onMark(marked === milestone.id ? 'all' : milestone.id)}
          />
        ))}
        {loose.length ? (
          <Stage
            pressed={marked === 'none'}
            onClick={() => onMark(marked === 'none' ? 'all' : 'none')}
            className="w-[104px] shrink-0"
          >
            <Parts tasks={loose} clock={clock} />
            <b className="text-[13.5px] font-semibold text-fg-1">Sem marco</b>{' '}
            <span>{count(loose.length, 'tarefa', 'tarefas')}</span>
          </Stage>
        ) : null}
        {milestones.length ? null : (
          <p className="m-0 flex-1 self-center px-3 text-[13.5px] text-balance text-fg-2">
            Um marco é uma entrega com data. Com ele, a tela conta os dias.
          </p>
        )}
        <button
          type="button"
          data-new-milestone=""
          onClick={(event) => onAdd(event.currentTarget)}
          className="flex w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[18px] border-0 bg-transparent p-0 py-2 text-[12.5px] font-medium text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
        >
          <IconPlus size={18} />
          <span>
            <span className="sr-only">Novo</span> Marco
          </span>
        </button>
      </div>
    </Pane>
  )
}

function Stage({
  pressed,
  className,
  style,
  onClick,
  children,
}: {
  pressed: boolean
  className?: string
  style?: React.CSSProperties
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      style={style}
      className={cn(
        'flex min-h-11 cursor-pointer flex-col items-start gap-[3px] rounded-[18px] border-0 px-3 pt-[13px] pb-[11px] text-left text-[12.5px] leading-[1.35] text-fg-3 transition-colors duration-(--dur-hover) focus-visible:shadow-focus md:max-lg:px-[9px]',
        pressed ? 'bg-fill-active inset-ring inset-ring-line-strong' : 'bg-transparent hover:bg-hover',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** A largura acompanha o tanto de tarefas, sem deixar um marco pequeno ilegível. */
const shareOf = (n: number) => Math.max(3, Math.min(7, n))

function MilestoneStage({
  milestone,
  tasks,
  next,
  clock,
  pressed,
  onClick,
}: {
  milestone: Milestone
  tasks: Task[]
  next: boolean
  clock: Clock
  pressed: boolean
  onClick: () => void
}) {
  const { today, timeZone } = clock
  const day = milestone.due_on
  const late = !milestone.completed_at && day !== null && day < today
  const done = tasks.filter((t) => t.completed_at).length
  const total = count(tasks.length, 'tarefa', 'tarefas')
  const share = shareOf(tasks.length)
  return (
    <Stage
      pressed={pressed}
      onClick={onClick}
      style={{ '--share': share } as React.CSSProperties}
      className="w-[calc(58px+var(--share)*17px)] shrink-0 md:w-auto md:min-w-[98px] md:shrink md:grow-(--share) md:basis-0 min-[73.75rem]:min-w-[118px]"
    >
      <Parts tasks={tasks} clock={clock} />
      <b
        className={cn(
          'line-clamp-2 max-w-full text-[13.5px] font-semibold wrap-anywhere',
          milestone.completed_at ? 'text-fg-2' : 'text-fg-1',
        )}
      >
        {milestone.name}
      </b>{' '}
      <span
        className={cn('tabular', late ? 'font-semibold text-danger-soft' : next ? 'text-fg-1' : undefined)}
      >
        {milestone.completed_at
          ? `✓ ${dateText(localDateKey(new Date(milestone.completed_at), timeZone), today)}`
          : day
            ? `${late ? '! ' : ''}${dateText(day, today)}${next || late ? `, ${awayText(day, today)}` : ''}`
            : 'Sem data'}
      </span>{' '}
      <span className="tabular max-md:sr-only">
        {tasks.length ? (milestone.completed_at ? total : `${done} de ${total}`) : 'sem tarefas'}
      </span>
    </Stage>
  )
}

/** Acima disto os traços viram risco: uma barra só, cheia até onde foi. */
const MAX_PARTS = 12

/** Um traço por tarefa: cheio é feita, contorno é aberta, vermelho é atrasada. */
function Parts({ tasks, clock }: { tasks: Task[]; clock: Clock }) {
  const sorted = [...tasks].sort((a, b) => Number(!a.completed_at) - Number(!b.completed_at))
  const bar = 'h-2.5 min-w-0 flex-1 rounded-full'
  const done = tasks.filter((t) => t.completed_at).length
  return (
    <span aria-hidden="true" className="mb-[7px] flex w-full gap-[3px]">
      {tasks.length === 0 ? (
        <i className={cn(bar, 'opacity-50 inset-ring inset-ring-tick-line/60')} />
      ) : tasks.length > MAX_PARTS ? (
        <i className={cn(bar, 'relative overflow-hidden inset-ring inset-ring-tick-line/60')}>
          <i
            className="absolute inset-y-0 left-0 rounded-full step"
            style={{ width: `${(done / tasks.length) * 100}%` }}
          />
        </i>
      ) : (
        sorted.map((task) => (
          <i
            key={task.id}
            className={cn(
              bar,
              task.completed_at
                ? 'step'
                : isLate(task, clock.now, clock.timeZone)
                  ? 'inset-ring-[1.5px] inset-ring-danger-soft'
                  : 'inset-ring inset-ring-tick-line/60',
            )}
          />
        ))
      )}
    </span>
  )
}
