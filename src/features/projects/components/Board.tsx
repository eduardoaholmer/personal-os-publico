import {
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  type UniqueIdentifier,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { type KeyboardEventHandler, type ReactNode, useRef, useState } from 'react'

import { isCalm, useGlide } from '@/components/ui'
import { type Task, type TaskStatus } from '@/features/tasks'
import { cn } from '@/lib/cn'

import { columnOf, type Columns, COLUMNS, columnsOf, overLimit, roomText, STATUSES } from '../columns'
import { type BoardMoves } from '../useBoardMoves'
import { count } from '../words'
import { AddTicket, LaneCount, OverLimit, Room } from './lane'
import { DoneTicket, TicketHead, type TicketInfo, TicketMeta, TicketParts } from './Ticket'

export type BoardProps = {
  /** As tarefas que passam no filtro de marco. */
  tasks: Task[]
  /** Todas em andamento no projeto: o limite vale para ele, não para o filtro. */
  doing: number
  limit: number | null
  moves: BoardMoves
  /** Onde nasce a tarefa nova: no marco escolhido, ou solta. */
  target: { id: string; name: string } | null
  /** O que cada cartão precisa saber além da tarefa. */
  ticket: (task: Task) => TicketInfo
}

/** As feitas são muitas e já acabaram: aparecem as últimas. */
const DONE_SHOWN = 5

const isLane = (id: UniqueIdentifier): id is TaskStatus => STATUSES.includes(id as TaskStatus)

type Placed = {
  data: { current?: { sortable?: { containerId: UniqueIdentifier; items: UniqueIdentifier[] } } }
}
const sortableOf = (item: Placed) => item.data.current?.sortable

/** A coluna em que o cartão está e, nela, o cartão mais perto. Fora das colunas, nada. */
const collide: CollisionDetection = (args) => {
  const { collisionRect: held, droppableContainers } = args
  const [lane] = pointerWithin({
    ...args,
    // Pelo teclado não há ponteiro: vale o canto do cartão.
    pointerCoordinates: args.pointerCoordinates ?? { x: held.left + 16, y: held.top + 16 },
    droppableContainers: droppableContainers.filter((c) => isLane(c.id)),
  })
  if (!lane) return []
  const near = closestCenter({
    ...args,
    droppableContainers: droppableContainers.filter((c) => sortableOf(c)?.containerId === lane.id),
  })
  return near.length ? near : [lane]
}

/** Setas para os lados mudam de coluna, na mesma altura; para cima e para baixo, de lugar. */
const byArrows: KeyboardCoordinateGetter = (event, { context }) => {
  const { active, over, collisionRect: held, droppableRects } = context
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.code]
  if (!step || !active || !held) return undefined
  event.preventDefault()
  const at = over ?? active
  const place = sortableOf(at)
  const lane = isLane(at.id) ? at.id : place?.containerId
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
    const next = STATUSES[STATUSES.indexOf(lane as TaskStatus) + step]
    const rect = next && droppableRects.get(next)
    return rect ? { x: rect.left + 12, y: held.top } : undefined
  }
  const next = place?.items[place.items.indexOf(at.id) + step]
  const rect = next === undefined ? undefined : droppableRects.get(next)
  // Descendo, é a base que encosta na base do vizinho: os cartões têm alturas diferentes.
  return rect && { x: rect.left, y: step > 0 ? rect.bottom - held.height : rect.top }
}

/** O quadro no computador: quatro colunas, com "Em andamento" mais larga e os cartões maiores. */
export function Board({ tasks, doing, limit, moves, target, ticket }: BoardProps) {
  const base = columnsOf(tasks)
  // Durante o arraste a ordem fica local. Mudou a lista, ela acabou: se a gravação falhar e tudo voltar
  // ao que era, o cartão volta junto.
  const [override, setOverride] = useState<{ source: Task[]; columns: Columns } | null>(null)
  const stale = override !== null && !sameTasks(override.source, tasks)
  if (stale) setOverride(null)
  const columns = override && !stale ? override.columns : base
  const [activeId, setActiveId] = useState<string | null>(null)
  const [allDone, setAllDone] = useState(false)
  const lanes = useRef<HTMLDivElement>(null)
  const active = activeId ? tasks.find((t) => t.id === activeId) : undefined
  useGlide(lanes, STATUSES.map((s) => columns[s].map((t) => t.id).join()).join('|'), {
    still: activeId !== null,
  })

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // No toque, segurar pega o cartão; passar o dedo continua rolando a página.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: byArrows }),
  )

  const laneOf = (id: UniqueIdentifier, from: Columns): TaskStatus | undefined =>
    isLane(id) ? id : STATUSES.find((s) => from[s].some((t) => t.id === id))
  const title = (id: UniqueIdentifier) => tasks.find((t) => t.id === id)?.title ?? ''
  /** "A fazer, 2 de 4" */
  const placeName = (id: UniqueIdentifier) => {
    const lane = laneOf(id, columns) ?? 'todo'
    const at = columns[lane].findIndex((t) => t.id === id)
    return columnOf(lane).name + (at < 0 ? '' : `, ${at + 1} de ${columns[lane].length}`)
  }

  function onDragStart({ active: { id } }: DragStartEvent) {
    setActiveId(String(id))
    setOverride({ source: tasks, columns: base })
  }

  function onDragOver({ active: held, over }: DragOverEvent) {
    if (!over) return
    const from = laneOf(held.id, columns)
    const to = laneOf(over.id, columns)
    const task = tasks.find((t) => t.id === held.id)
    if (!from || !to || !task || from === to) return
    const list = columns[to]
    const at = list.findIndex((t) => t.id === over.id)
    const moved = held.rect.current.translated
    const below = moved && at >= 0 && moved.top > over.rect.top + over.rect.height / 2
    const index = at < 0 ? list.length : at + (below ? 1 : 0)
    setOverride({
      source: tasks,
      columns: {
        ...columns,
        [from]: columns[from].filter((t) => t.id !== held.id),
        [to]: [...list.slice(0, index), task, ...list.slice(index)],
      },
    })
  }

  function onDragEnd({ active: held, over }: DragEndEvent) {
    setActiveId(null)
    const task = tasks.find((t) => t.id === held.id)
    const to = over ? laneOf(held.id, columns) : undefined
    // "Feito" segue a ordem em que as tarefas foram concluídas: ali não se reordena.
    if (!task || !over || !to || (to === 'done' && task.completed_at)) return setOverride(null)
    let list = columns[to]
    const from = list.findIndex((t) => t.id === task.id)
    const at = list.findIndex((t) => t.id === over.id)
    if (at >= 0 && at !== from) list = arrayMove(list, from, at)
    setOverride({ source: tasks, columns: { ...columns, [to]: list } })
    moves.move(
      task,
      to,
      list,
      list.findIndex((t) => t.id === task.id),
    )
  }

  function cancel() {
    setActiveId(null)
    setOverride(null)
  }

  // Quem está sendo arrastado já conta na coluna em que está agora.
  const now = doing + columns.doing.length - base.doing.length

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={cancel}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Para mover, pressione Espaço ou Enter. Use as setas para mudar de lugar e de coluna, Espaço para soltar e Esc para cancelar.',
        },
        announcements: {
          onDragStart: ({ active: held }) => `Pegou “${title(held.id)}”.`,
          onDragOver: ({ active: held, over }) =>
            over ? `“${title(held.id)}” em ${placeName(over.id)}.` : `“${title(held.id)}” fora das colunas.`,
          onDragEnd: ({ active: held, over }) =>
            over
              ? `“${title(held.id)}” solto em ${placeName(over.id)}.`
              : `“${title(held.id)}” voltou ao lugar.`,
          onDragCancel: ({ active: held }) => `Movimento cancelado. “${title(held.id)}” voltou ao lugar.`,
        },
      }}
    >
      <div
        ref={lanes}
        className="grid min-h-[430px] grid-cols-[minmax(0,1fr)_minmax(0,1.42fr)_minmax(0,0.96fr)_minmax(0,0.96fr)] border-t border-divider"
      >
        {COLUMNS.map(({ status, name, empty }) => {
          const list = columns[status]
          const held = activeId !== null && list.some((t) => t.id === activeId)
          const shown = status === 'done' && !allDone ? list.slice(0, DONE_SHOWN + (held ? 1 : 0)) : list
          const room = status === 'doing' ? roomText(limit, now) : null
          const over = status === 'doing' && overLimit(limit, now)
          return (
            <Lane
              key={status}
              status={status}
              label={`${name}, ${count(list.length, 'tarefa', 'tarefas')}`}
              held={held}
              head={
                <>
                  {name}
                  <LaneCount
                    count={status === 'doing' ? now : list.length}
                    limit={status === 'doing' ? limit : null}
                  />
                </>
              }
              ids={shown.map((t) => t.id)}
              before={status === 'todo' ? <AddTicket target={target} onAdd={moves.add} /> : null}
              after={
                <>
                  {over && limit ? <OverLimit limit={limit} /> : null}
                  {!list.length && !room ? (
                    <p className="m-0 px-1.5 py-0.5 text-[13px] text-fg-3">{empty}</p>
                  ) : null}
                  {list.length > shown.length ? (
                    <button
                      type="button"
                      onClick={() => setAllDone(true)}
                      className="min-h-11 cursor-pointer self-start rounded-item border-0 bg-transparent px-1.5 text-[13.5px] font-medium text-link hover:bg-hover focus-visible:shadow-focus"
                    >
                      Mais {list.length - shown.length} <span className="sr-only">feitas</span>
                    </button>
                  ) : null}
                </>
              }
            >
              {shown.map((task) => (
                <SortableTicket key={task.id} info={ticket(task)} lane={status} held={task.id === activeId} />
              ))}
              {room ? <Room text={room} /> : null}
            </Lane>
          )
        })}
      </div>
      <DragOverlay dropAnimation={isCalm() ? null : undefined}>
        {active ? (
          <div className="w-fit max-w-[280px] rotate-[1.5deg] cursor-grabbing truncate rounded-control bg-pin-hover px-[15px] py-2.5 text-[14px] font-medium shadow-modal inset-ring inset-ring-line-strong">
            {active.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

/** A lista filtrada é refeita a cada pintura; o que importa é se alguma tarefa mudou. */
const sameTasks = (a: Task[], b: Task[]) => a.length === b.length && a.every((task, i) => task === b[i])

function Lane({
  status,
  label,
  held,
  head,
  ids,
  before,
  after,
  children,
}: {
  status: TaskStatus
  label: string
  /** O cartão que está sendo arrastado está aqui. */
  held: boolean
  head: ReactNode
  ids: string[]
  before: ReactNode
  after: ReactNode
  children: ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: status })
  const doing = status === 'doing'
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        'flex min-w-0 flex-col gap-2.5 border-l border-divider px-3 pt-3 pb-5 transition-colors duration-(--dur-hover) first:border-l-0',
        held ? 'bg-lane-over' : doing && 'bg-lane-now',
      )}
    >
      <h3
        className={cn(
          'm-0 flex min-h-[30px] items-baseline gap-[9px] px-1.5 pt-1.5 font-display font-semibold tracking-[-0.01em]',
          doing ? 'text-[16px]' : 'text-[14.5px]',
        )}
      >
        {head}
      </h3>
      {before}
      <SortableContext id={status} items={ids} strategy={verticalListSortingStrategy}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 empty:hidden">{children}</ul>
      </SortableContext>
      {after}
    </section>
  )
}

function SortableTicket({ info, lane, held }: { info: TicketInfo; lane: TaskStatus; held: boolean }) {
  const { task } = info
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } = useSortable({
    id: task.id,
  })
  const { onKeyDown, ...pointer } = listeners ?? {}
  const done = lane === 'done'
  const doing = lane === 'doing'
  return (
    <li
      ref={setNodeRef}
      data-task={task.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...pointer}
      className={cn(
        'relative cursor-grab touch-manipulation',
        done
          ? 'rounded-card pr-3 pl-0.5 hover:bg-hover'
          : doing
            ? 'rounded-widget bg-ticket-big py-1.5 pr-4 pl-1 inset-ring inset-ring-ticket-big-line hover:bg-ticket-big-hover'
            : 'rounded-card bg-ticket py-1 pr-3 pl-0.5 inset-ring inset-ring-line hover:bg-ticket-hover',
        held && 'opacity-35',
      )}
    >
      {done ? (
        <DoneTicket {...info} />
      ) : (
        <>
          <TicketHead {...info} big={doing} />
          {doing ? <TicketParts {...info} /> : null}
          <TicketMeta {...info} big={doing} />
        </>
      )}
      {/* Com o mouse o cartão inteiro se arrasta. Este é o caminho do teclado: aparece ao receber o foco. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        onKeyDown={onKeyDown as KeyboardEventHandler<HTMLButtonElement> | undefined}
        aria-label={`Mover “${task.title}”`}
        className="pointer-events-none absolute top-1.5 right-1.5 flex min-h-8 items-center rounded-full border-0 bg-pin-hover px-3 text-[12.5px] font-medium text-fg-1 opacity-0 focus-visible:opacity-100 focus-visible:shadow-focus"
      >
        Mover
      </button>
    </li>
  )
}
