import { type ReactNode, useId } from 'react'

import { Button, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fullDay } from '@/lib/dates'

import { compareTasks, type TaskGroup } from '../grouping'
import { type Task } from '../types'
import { dayTasks } from '../weeks'
import { type LineContext, TaskLine } from './TaskLine'

const TextLink = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className="min-h-11 cursor-pointer rounded-item border-0 bg-transparent p-0 text-left text-[13px] font-medium text-link hover:underline focus-visible:shadow-focus"
  >
    {children}
  </button>
)

const Rows = ({ tasks, kind, line }: { tasks: Task[]; kind: TaskGroup['kind']; line: LineContext }) => (
  <ul className="m-0 flex min-w-0 list-none flex-col p-0">
    {tasks.map((task) => (
      <TaskLine key={task.id} task={task} kind={kind} line={line} />
    ))}
  </ul>
)

/** Um grupo: o dia ao lado, e as tarefas dele à direita. No celular, o dia fica em cima. */
export function Group({
  group,
  line,
  onBringToToday,
}: {
  group: TaskGroup
  line: LineContext
  /** Só nas atrasadas, quando é mais de uma. */
  onBringToToday?: (tasks: Task[]) => void
}) {
  const id = useId()
  const { kind, title, note, items } = group
  return (
    <section
      aria-labelledby={id}
      className="border-t border-divider first:border-t-0 md:grid md:grid-cols-[112px_minmax(0,1fr)] md:gap-x-2.5 md:pt-1.5 md:first:border-t"
    >
      <div className="flex min-h-11 items-center gap-2 px-2 md:sticky md:top-5 md:flex-col md:items-start md:gap-px md:self-start md:px-0 md:pt-[9px] md:pb-3">
        <h2
          id={id}
          className={cn(
            'm-0 font-display text-[15.5px] leading-snug font-semibold',
            kind === 'overdue' ? 'text-danger-soft' : kind === 'today' ? 'text-lume' : 'text-fg-1',
          )}
        >
          {title}
        </h2>
        <span className="text-[13.5px] text-fg-3 tabular">{note}</span>
        {kind === 'overdue' && onBringToToday && items.length > 1 ? (
          <span className="max-md:ml-auto md:-mt-1">
            <TextLink onClick={() => onBringToToday(items)}>Passar para hoje</TextLink>
          </span>
        ) : null}
      </div>
      <Rows tasks={items} kind={kind} line={line} />
    </section>
  )
}

/** Um dia só, escolhido na faixa: as abertas dele e, até hoje, as que foram feitas nele. */
export function OneDay({
  day,
  tasks,
  filter,
  line,
  onAll,
}: {
  day: string
  tasks: Task[]
  /** O filtro em uso, se não for "Todas": o dia pode ter tarefas que ele esconde. */
  filter?: string
  line: LineContext
  onAll: () => void
}) {
  const id = useId()
  const { done, open } = dayTasks(tasks, day, line.timeZone)
  const past = day < line.today
  const items = [...open.sort(compareTasks), ...(day <= line.today ? done : [])]
  return (
    <section aria-labelledby={id} className="flex flex-col md:border-t md:border-divider md:pt-1.5">
      <div className="flex min-h-11 items-center gap-2 px-2 md:px-0">
        <h2 id={id} className="m-0 font-display text-[15.5px] font-semibold">
          {fullDay(day)}
        </h2>
        {items.length ? <span className="text-[13.5px] text-fg-3 tabular">{items.length}</span> : null}
        <span className="ml-auto shrink-0">
          <TextLink onClick={onAll}>Ver todas</TextLink>
        </span>
      </div>
      {items.length ? (
        <Rows tasks={items} kind={past ? 'overdue' : 'day'} line={line} />
      ) : (
        <Nothing
          title={filter ? `Nada em “${filter}” nesse dia` : past ? 'Nada feito nesse dia' : 'Dia livre'}
        >
          {past || filter ? null : (
            <>
              Escreva acima<span className="max-md:hidden">, ou arraste uma tarefa para cá</span>.
            </>
          )}
        </Nothing>
      )}
    </section>
  )
}

export function Nothing({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <strong className="font-display text-[17px] font-semibold">{title}</strong>
      {children ? <p className="m-0 text-[13.5px] text-fg-2">{children}</p> : null}
      {action ? (
        <Button size="sm" variant="glass" className="mt-1.5" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  )
}

/** As que ainda esperam um dia. Coluna própria no computador, depois da lista no resto. */
export function NoDate({ tasks, line }: { tasks: Task[]; line: LineContext }) {
  const id = useId()
  return (
    <Pane
      aria-labelledby={id}
      className="gap-2! max-md:px-2.5! max-md:py-3.5! xl:sticky! xl:top-5 xl:max-h-[calc(100dvh-40px)] xl:overflow-y-auto xl:px-4!"
    >
      <h2 id={id} className="m-0 font-display text-widget max-md:px-2 xl:px-1.5">
        Sem data <span className="text-[13.5px] font-normal text-fg-3 tabular">{tasks.length}</span>
      </h2>
      <p className="m-0 text-[13.5px] text-fg-2 max-md:px-2 xl:px-1.5">
        Esperando um dia. A mais antiga vem primeiro.
      </p>
      <div className="border-t border-divider pt-1">
        <Rows tasks={tasks} kind="none" line={line} />
      </div>
    </Pane>
  )
}
