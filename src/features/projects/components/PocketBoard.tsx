import { useRef, useState } from 'react'

import { IconArrowRight, useGlide } from '@/components/ui'
import { type TaskStatus } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'

import { columnOf, COLUMNS, columnsOf, overLimit, roomText, STATUSES } from '../columns'
import { useSwipe } from '../useSwipe'
import { count } from '../words'
import { type BoardProps } from './Board'
import { AddTicket, LaneCount, OverLimit, Room } from './lane'
import { DoneTicket, TicketHead, type TicketInfo, TicketMeta, TicketParts } from './Ticket'

const DONE_SHOWN = 8

/** O quadro no celular e no tablet: uma coluna por vez, com as outras em abas. */
export function PocketBoard({ tasks, doing, limit, moves, target, ticket }: BoardProps) {
  const columns = columnsOf(tasks)
  // Projeto vazio abre onde se escreve a primeira tarefa.
  const [current, setCurrent] = useState<TaskStatus>(tasks.length ? 'doing' : 'todo')
  const [allDone, setAllDone] = useState(false)
  const lane = useRef<HTMLDivElement>(null)
  const refocus = useFocusKeeper()
  const { name, empty } = columnOf(current)
  const list = columns[current]
  const shown = current === 'done' && !allDone ? list.slice(0, DONE_SHOWN) : list
  const room = current === 'doing' ? roomText(limit, doing) : null
  useGlide(lane, `${current}:${shown.map((t) => t.id).join()}`)

  return (
    <>
      <div
        role="group"
        aria-label="Coluna"
        className="relative no-scrollbar flex gap-1 overflow-x-auto px-3 pt-1 pb-2.5"
      >
        {COLUMNS.map((column) => (
          <button
            key={column.status}
            type="button"
            data-lane={column.status}
            aria-pressed={column.status === current}
            onClick={() => setCurrent(column.status)}
            className={cn(
              'flex min-h-11 flex-[1_0_auto] cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 px-[13px] text-[13.5px] font-medium focus-visible:shadow-focus',
              column.status === current
                ? 'bg-fill-active text-fg-1 inset-ring inset-ring-line-strong'
                : 'bg-transparent text-fg-2',
            )}
          >
            {column.short}
            <LaneCount
              count={column.status === 'doing' ? doing : columns[column.status].length}
              limit={column.status === 'doing' ? limit : null}
            />
          </button>
        ))}
      </div>
      <section
        aria-label={`${name}, ${count(list.length, 'tarefa', 'tarefas')}`}
        className="flex flex-col gap-2.5 overflow-x-clip px-3 pb-4"
      >
        {current === 'todo' ? <AddTicket target={target} onAdd={moves.add} /> : null}
        <div ref={lane}>
          <ul key={current} className="m-0 flex list-none flex-col gap-2 p-0">
            {shown.map((task) => (
              <SwipeTicket
                key={task.id}
                info={ticket(task)}
                lane={current}
                onStep={(step) => {
                  const to = STATUSES[STATUSES.indexOf(current) + step]
                  if (!to) return
                  // O cartão foi embora: o foco fica na aba da coluna em que ele estava.
                  refocus(`[data-lane="${current}"]`)
                  moves.move(task, to, columns[to])
                }}
              />
            ))}
            {room ? <Room text={room} /> : null}
          </ul>
        </div>
        {current === 'doing' && limit && overLimit(limit, doing) ? <OverLimit limit={limit} /> : null}
        {!list.length && !room ? <p className="m-0 px-1.5 py-2 text-[13.5px] text-fg-3">{empty}</p> : null}
        {list.length > shown.length ? (
          <button
            type="button"
            onClick={() => setAllDone(true)}
            className="min-h-11 cursor-pointer self-start rounded-item border-0 bg-transparent px-1.5 text-[13.5px] font-medium text-link focus-visible:shadow-focus"
          >
            Mais {list.length - shown.length} <span className="sr-only">feitas</span>
          </button>
        ) : null}
      </section>
    </>
  )
}

function SwipeTicket({
  info,
  lane,
  onStep,
}: {
  info: TicketInfo
  lane: TaskStatus
  onStep: (step: 1 | -1) => void
}) {
  const at = STATUSES.indexOf(lane)
  const [back, next] = [COLUMNS[at - 1], COLUMNS[at + 1]]
  const start = useSwipe({ next: Boolean(next), back: Boolean(back) }, onStep)
  const done = lane === 'done'
  const doing = lane === 'doing'
  const side =
    'pointer-events-none absolute inset-y-0 hidden items-center text-[13.5px] font-semibold whitespace-nowrap text-fg-2 group-data-swipe/ticket:flex group-data-[swipe=armed]/ticket:text-lume'
  return (
    <li
      data-task={info.task.id}
      onPointerDown={start}
      className={cn(
        'group/ticket relative touch-pan-y data-swipe:z-10',
        done
          ? 'rounded-card pr-3 pl-0.5'
          : doing
            ? 'rounded-widget bg-ticket-big py-1.5 pr-3 pl-0.5 inset-ring inset-ring-ticket-big-line'
            : 'rounded-card bg-ticket py-1 pr-3 pl-0.5 inset-ring inset-ring-line',
      )}
    >
      <span aria-hidden="true" className={cn(side, 'right-full mr-3.5')}>
        {next?.short}
      </span>
      <span aria-hidden="true" className={cn(side, 'left-full ml-3.5')}>
        {back?.short}
      </span>
      {done ? (
        <DoneTicket {...info} />
      ) : (
        <>
          <TicketHead {...info} big={doing} />
          {doing ? <TicketParts {...info} /> : null}
          <TicketMeta {...info} big={doing}>
            {next ? (
              <button
                type="button"
                onClick={() => onStep(1)}
                className="-my-2 ml-auto flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border-0 bg-transparent px-1.5 text-[13.5px] font-medium text-link focus-visible:shadow-focus"
              >
                <span className="sr-only">Mover “{info.task.title}” para</span> {next.short}
                <IconArrowRight size={15} />
              </button>
            ) : null}
          </TicketMeta>
        </>
      )}
    </li>
  )
}
