import { useId } from 'react'

import { RoundCheck } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { localDateKey } from '@/lib/dates'

import { type PullNote } from '../code'
import { type Clock } from '../overview'
import { awayText, dateText, dueWords } from '../words'
import { Diamond, DueText } from './parts'

/** O que um cartão do quadro mostra, igual no computador e no celular. */
export type TicketInfo = {
  task: Task
  parts: Task[]
  /** O nome do marco, só quando o quadro mostra todos. */
  milestone?: string
  /** O PR ligado à tarefa, e como ele está. */
  pull?: PullNote | undefined
  clock: Clock
  onOpen: (task: Task) => void
  onToggle: (task: Task, done: boolean) => void
  onTick: (part: Task, done: boolean) => void
}

/** A bolinha e o nome. Em andamento, o nome é maior. */
export function TicketHead({
  task,
  big = false,
  onOpen,
  onToggle,
}: Pick<TicketInfo, 'task' | 'onOpen' | 'onToggle'> & { big?: boolean }) {
  return (
    <div className="flex items-center">
      <RoundCheck
        small
        checked={Boolean(task.completed_at)}
        onChange={(done) => onToggle(task, done)}
        label={`${task.completed_at ? 'Reabrir' : 'Concluir'}: ${task.title}`}
        className="h-11 w-11! min-[73.75rem]:w-10!"
      />
      <button
        type="button"
        data-open={task.id}
        onClick={() => onOpen(task)}
        className={cn(
          'min-h-11 min-w-0 flex-1 cursor-pointer rounded-item border-0 bg-transparent px-0 py-2 text-left leading-[1.35] wrap-anywhere text-fg-1 focus-visible:shadow-focus',
          big
            ? 'font-display text-[16.5px] font-semibold tracking-[-0.01em] min-[73.75rem]:text-[16px]'
            : 'text-[15px] font-medium min-[73.75rem]:text-[13.5px]',
        )}
      >
        {task.title}
      </button>
    </div>
  )
}

/** Mais que isto vira lista dentro de cartão: o resto está nos detalhes. */
const MAX_PARTS = 6

/** As subtarefas para marcar ali mesmo. */
export function TicketParts({
  task,
  parts,
  onTick,
  onOpen,
}: Pick<TicketInfo, 'task' | 'parts' | 'onTick' | 'onOpen'>) {
  const id = useId()
  if (!parts.length) return null
  const more = parts.length - MAX_PARTS
  return (
    <ul className="m-0 mb-1.5 flex list-none flex-col p-0 pl-[42px] min-[73.75rem]:-mt-1 min-[73.75rem]:pl-9">
      {parts.slice(0, MAX_PARTS).map((part) => {
        const done = Boolean(part.completed_at)
        return (
          <li key={part.id}>
            <label
              htmlFor={`${id}-${part.id}`}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-1 text-[13.5px] leading-snug hover:bg-hover min-[73.75rem]:min-h-[34px]',
                done ? 'text-fg-3' : 'text-fg-1',
              )}
            >
              <input
                id={`${id}-${part.id}`}
                type="checkbox"
                checked={done}
                onChange={(event) => onTick(part, event.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-[15px] shrink-0 place-items-center rounded-[5px] text-[11px] font-extrabold peer-focus-visible:shadow-focus',
                  done ? 'bg-agenda-bar text-on-step' : 'inset-ring-[1.5px] inset-ring-fg-1/40',
                )}
              >
                {done ? '✓' : null}
              </span>
              <span className={cn('min-w-0 wrap-anywhere', done && 'line-through')}>{part.title}</span>
            </label>
          </li>
        )
      })}
      {more > 0 ? (
        <li>
          <button
            type="button"
            onClick={() => onOpen(task)}
            className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-transparent px-1 text-[13px] font-medium text-link focus-visible:shadow-focus min-[73.75rem]:min-h-[34px]"
          >
            Mais {more} <span className="sr-only">subtarefas de {task.title}</span>
          </button>
        </li>
      ) : null}
    </ul>
  )
}

/** Prazo, prioridade alta, o marco, o PR e quantas subtarefas. Vazio, não ocupa linha. */
export function TicketMeta({
  task,
  parts,
  milestone,
  pull,
  clock,
  big = false,
  children,
}: Pick<TicketInfo, 'task' | 'parts' | 'milestone' | 'pull' | 'clock'> & {
  big?: boolean
  children?: React.ReactNode
}) {
  const due = dueWords(task, clock)
  const high = task.priority === 'high'
  const counted = !big && parts.length > 0
  if (!due && !high && !milestone && !pull && !counted && !children) return null
  return (
    <div className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-[3px] pb-[9px] pl-[46px] text-[12.5px] text-fg-3 min-[73.75rem]:pl-10">
      {due ? <DueText due={due} /> : null}
      {high ? <span className="font-medium text-warning-fg">↑ Alta</span> : null}
      {milestone ? (
        <span className="flex max-w-full min-w-0 items-center gap-2">
          <Diamond tone="open" className="ml-0.5 size-[7px]!" />
          <span className="truncate">{milestone}</span>
        </span>
      ) : null}
      {pull ? (
        <span className={cn('tabular', pull.late && 'font-medium text-danger-soft')}>
          {pull.state ? `${pull.text}, ${pull.state}` : pull.text}
        </span>
      ) : null}
      {counted ? (
        <span className="tabular">
          {parts.filter((p) => p.completed_at).length} de {parts.length}
          <span className="sr-only"> subtarefas</span>
        </span>
      ) : null}
      {children}
    </div>
  )
}

/** Uma feita: riscada, com o dia em que terminou. */
export function DoneTicket({
  task,
  clock,
  onOpen,
  onToggle,
}: Omit<TicketInfo, 'parts' | 'milestone' | 'onTick'>) {
  const day = task.completed_at ? localDateKey(new Date(task.completed_at), clock.timeZone) : null
  const recent = day ? awayText(day, clock.today) : ''
  return (
    <div className="flex items-center">
      <RoundCheck
        small
        checked
        onChange={(done) => onToggle(task, done)}
        label={`Reabrir: ${task.title}`}
        className="h-11 w-11! min-[73.75rem]:w-10!"
      />
      <button
        type="button"
        data-open={task.id}
        onClick={() => onOpen(task)}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center rounded-item border-0 bg-transparent px-0 py-1.5 text-left text-[15px] leading-[1.35] font-medium text-fg-3 focus-visible:shadow-focus min-[73.75rem]:text-[13.5px]"
      >
        <span className="wrap-anywhere line-through">{task.title}</span>{' '}
        {day ? (
          <span className="text-[12.5px] font-normal first-letter:uppercase">
            {recent.startsWith('há') ? dateText(day, clock.today) : recent}
          </span>
        ) : null}
      </button>
    </div>
  )
}
