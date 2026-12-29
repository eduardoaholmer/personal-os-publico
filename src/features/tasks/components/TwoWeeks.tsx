import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { IconChevronLeft, IconChevronRight, Led, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fullDay, shortDate, weekdayOf, weekdayShort } from '@/lib/dates'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { groupOf } from '../grouping'
import { count } from '../labels'
import { type Task } from '../types'
import { dayTasks, FIRST_SHIFT, LAST_SHIFT, nextTaskWhen, twoWeeks } from '../weeks'
import { Stroke } from './Stroke'

/** Mais que isto não cabe na altura da faixa; o número em cima diz quantas são. */
const MAX_STROKES = 9
const MIN_DONE = 3

type Props = {
  /** As de primeiro nível, dentro do espaço escolhido. */
  tasks: Task[]
  today: string
  timeZone: string
  weekStart: number
  selected: string | null
  onSelect: (day: string | null) => void
  /** Há uma tarefa sendo arrastada, e o dia em que ela está. */
  dragging: boolean
  over: string | null
}

/** Hoje em número e as tarefas de cada dia em traços. Tocar num dia filtra a lista. */
export function TwoWeeks({ tasks, today, timeZone, weekStart, selected, onSelect, dragging, over }: Props) {
  const [shift, setShift] = useState(0)
  const wide = useMediaQuery('(min-width: 768px)')
  const strip = useRef<HTMLDivElement>(null)
  // No celular cabe uma semana, e se desliza da passada até daqui a três.
  const days = wide
    ? twoWeeks(today, weekStart, shift)
    : [...twoWeeks(today, weekStart, FIRST_SHIFT), ...twoWeeks(today, weekStart, FIRST_SHIFT + 2)]
  const first = days[0] as string
  const last = days.at(-1) as string

  useLayoutEffect(() => {
    const node = strip.current
    const monday = node?.children[7] as HTMLElement | undefined
    if (node && monday && !wide)
      node.scrollLeft = monday.offsetLeft - (node.children[0] as HTMLElement).offsetLeft
  }, [wide, today, weekStart])

  return (
    <Pane
      aria-label="Duas semanas"
      className={cn(
        'gap-x-[38px]! gap-y-3! pb-3! md:pb-[18px]! lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:px-[26px]!',
        // A faixa acompanha a rolagem enquanto se arrasta, para o dia estar sempre à mão.
        dragging && 'sticky! top-5 z-20 bg-surface-solid!',
      )}
    >
      <Today tasks={tasks} today={today} timeZone={timeZone} />
      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="flex min-h-11 items-center gap-2 max-md:hidden">
          <h2 className="m-0 mr-auto font-display text-[15px] font-semibold">
            {shortDate(first)} a {shortDate(last)}
          </h2>
          <span className="mr-1.5 flex items-center gap-3.5 text-[13px] text-fg-3">
            <span className="flex items-center gap-[7px]">
              <Stroke tone="done" className="h-2 w-[18px]" />
              feita
            </span>
            <span className="flex items-center gap-[7px]">
              <Stroke tone="open" className="h-2 w-[18px]" />
              aberta
            </span>
          </span>
          <Arrow label="Semana anterior" disabled={shift <= FIRST_SHIFT} onClick={() => setShift(shift - 1)}>
            <IconChevronLeft size={18} />
          </Arrow>
          <Arrow label="Próxima semana" disabled={shift >= LAST_SHIFT} onClick={() => setShift(shift + 1)}>
            <IconChevronRight size={18} />
          </Arrow>
        </div>
        <div
          ref={strip}
          role="group"
          aria-label="Dias"
          className="-mx-2 no-scrollbar grid snap-x snap-mandatory auto-cols-[calc((100%-24px)/7)] grid-flow-col gap-1 overflow-x-auto py-1 md:mx-0 md:auto-cols-fr md:overflow-visible md:py-0"
        >
          {days.map((day, i) => (
            <Day
              key={day}
              day={day}
              today={today}
              {...dayTasks(tasks, day, timeZone)}
              newWeek={i % 7 === 0}
              selected={selected === day}
              onSelect={() => onSelect(selected === day ? null : day)}
              dragging={dragging}
              over={over === day}
            />
          ))}
        </div>
      </div>
    </Pane>
  )
}

/** Quantas pedem atenção hoje, em letreiro: as atrasadas e as de hoje, como no contador do menu. */
function Today({ tasks, today, timeZone }: Pick<Props, 'tasks' | 'today' | 'timeZone'>) {
  const { done, open } = dayTasks(tasks, today, timeZone)
  const late = tasks.filter((t) => !t.completed_at && groupOf(t, today, timeZone) === 'overdue').length
  const total = open.length + late
  const next = nextTaskWhen(tasks, today, timeZone)
  const doneText = count(done.length, 'feita hoje', 'feitas hoje')

  let title: string
  let note: ReactNode
  if (tasks.length === 0) {
    title = 'Nada anotado ainda'
    note = 'Os dias enchem conforme você escreve.'
  } else if (total > 0) {
    title = total === 1 ? 'tarefa para hoje' : 'tarefas para hoje'
    note = (
      <>
        {late ? (
          <>
            <span className="font-semibold text-danger-soft">! {count(late, 'atrasada', 'atrasadas')}</span>
            {' · '}
          </>
        ) : null}
        {doneText}
      </>
    )
  } else {
    title = done.length ? 'Hoje está limpo' : 'Nada para hoje'
    const waiting = tasks.filter((t) => !t.completed_at && !t.due_at).length
    note = [
      done.length ? `${count(done.length, 'feita', 'feitas')}.` : null,
      next
        ? `A próxima é ${next}.`
        : waiting
          ? `${count(waiting, 'espera', 'esperam')} você escolher um dia.`
          : 'Nenhuma aberta.',
    ]
      .filter(Boolean)
      .join(' ')
  }

  return (
    <div className="flex min-w-[178px] items-center gap-5 lg:flex-col lg:items-start lg:gap-4 lg:self-center">
      <Led text={String(total)} className="h-[58px] md:h-[68px] lg:h-[88px]" />
      <div className="min-w-0">
        <p className="m-0 font-display text-[18px] leading-tight font-semibold tracking-[-0.02em] md:text-[21px]">
          <span className="sr-only">{total} </span>
          {title}
        </p>
        <p className="m-0 text-[13.5px] text-fg-2 md:mt-1">{note}</p>
      </div>
    </div>
  )
}

const Arrow = ({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
  >
    {children}
  </button>
)

function Day({
  day,
  today,
  done,
  open,
  newWeek,
  selected,
  onSelect,
  dragging,
  over,
}: {
  day: string
  today: string
  done: Task[]
  open: Task[]
  newWeek: boolean
  selected: boolean
  onSelect: () => void
  dragging: boolean
  over: boolean
}) {
  const past = day < today
  const now = day === today
  const late = past && open.length > 0
  const weekend = weekdayOf(day) % 6 === 0
  const doneShown = Math.min(done.length, Math.max(MAX_STROKES - open.length, MIN_DONE))
  const openShown = Math.min(open.length, MAX_STROKES - doneShown)
  const said = [
    past || now ? count(done.length, 'feita', 'feitas') : null,
    late
      ? count(open.length, 'atrasada', 'atrasadas')
      : past
        ? null
        : count(open.length, 'aberta', 'abertas'),
  ].filter(Boolean)

  return (
    <button
      type="button"
      data-day={day}
      data-past={past ? '' : undefined}
      aria-pressed={selected}
      title={fullDay(day)}
      onClick={onSelect}
      className={cn(
        'relative flex min-h-[118px] cursor-pointer flex-col items-center justify-end gap-1.5 rounded-card border-0 bg-transparent px-0.5 pt-2 pb-[9px] text-[12.5px] leading-[1.1] text-fg-3 transition-[background-color,box-shadow] duration-(--dur-control) hover:bg-hover focus-visible:shadow-focus md:min-h-[168px] md:gap-[7px]',
        now && 'bg-linear-to-b from-transparent to-lume-dim',
        newWeek &&
          'snap-start not-first:before:absolute not-first:before:top-[18px] not-first:before:bottom-2.5 not-first:before:-left-[2.5px] not-first:before:w-px not-first:before:bg-line-strong',
        selected && 'bg-fill-active inset-ring inset-ring-line-strong',
        dragging &&
          (past
            ? 'opacity-35'
            : over
              ? 'bg-planned-dim inset-ring-2 inset-ring-violet'
              : 'inset-ring inset-ring-line'),
      )}
    >
      {open.length || (past && done.length) ? (
        <span
          aria-hidden="true"
          className={cn(
            'leading-none tabular',
            late
              ? 'font-semibold text-danger-soft'
              : past
                ? 'font-medium text-fg-3'
                : 'font-semibold text-fg-2',
          )}
        >
          {late ? '! ' : ''}
          {open.length || done.length}
        </span>
      ) : null}
      <span aria-hidden="true" className="flex w-full flex-col-reverse items-center gap-[3px] md:gap-[5px]">
        {Array.from({ length: doneShown + openShown }, (_, i) => (
          <Stroke
            key={i}
            tone={i < doneShown ? 'done' : late ? 'late' : now ? 'today' : 'open'}
            className="h-[5px] w-[min(28px,64%)] transition-[scale] duration-(--dur-layout) ease-glass md:h-2 starting:scale-x-0"
          />
        ))}
      </span>
      <span
        aria-hidden="true"
        className={cn('w-full shrink-0', now ? 'h-0.5 bg-lume shadow-lume' : 'h-px bg-line-strong')}
      />
      <span className={now ? 'font-semibold text-lume' : undefined}>{now ? 'hoje' : weekdayShort(day)}</span>{' '}
      <span
        className={cn(
          'font-display text-[16px] font-semibold tabular',
          now ? 'text-lume' : weekend ? 'text-fg-2' : 'text-fg-1',
        )}
      >
        {Number(day.slice(8))}
      </span>
      <span className="sr-only">, {said.join(', ')}</span>
    </button>
  )
}
