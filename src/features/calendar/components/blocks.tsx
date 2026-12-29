import { useDraggable } from '@dnd-kit/core'
import { type HTMLAttributes, type ReactNode, type SyntheticEvent } from 'react'

import { RoundCheck } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { clockText } from '@/lib/duration'

import { paintOf, useBoard } from '../board'
import { type DragData, dragDataOf, resizeDataOf } from '../drag'
import { conflictsOf, momentOf } from '../free'
import { type DayChip, type TimedItem } from '../items'
import { chipKind, kindOf, placeOf, spanOf } from '../labels'
import { boxOf, HOUR_PX, type Placed, stackOffset } from '../week'

const stop = (event: SyntheticEvent) => event.stopPropagation()

export function Dot({ className }: { className?: string }) {
  return <i aria-hidden="true" className={cn('size-[7px] shrink-0 rounded-full bg-(--c)', className)} />
}

const Diamond = () => <i aria-hidden="true" className="mx-[3px] size-[7px] shrink-0 rotate-45 bg-(--c)" />

/** Concluir sem abrir. Não deixa o arrastar do bloco começar por aqui. */
export function Check({ task, small, className }: { task: Task; small?: boolean; className?: string }) {
  const { toggle } = useBoard()
  const done = task.completed_at !== null
  return (
    <span role="presentation" className="contents" onMouseDown={stop} onTouchStart={stop}>
      <RoundCheck
        small={small}
        checked={done}
        label={`${done ? 'Reabrir' : 'Concluir'}: ${task.title}`}
        onChange={(checked) => toggle(task, checked)}
        className={className}
      />
    </span>
  )
}

type DragProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'span'
  dragId: string
  data: DragData | null
}

/** O que se arrasta para a grade. O teclado usa o cartão do item, então aqui não há papel de botão. */
export function Draggable({ as: Tag = 'div', dragId, data, className, ...props }: DragProps) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: dragId,
    data: data ?? undefined,
    disabled: !data,
  })
  return (
    <Tag
      ref={setNodeRef}
      {...props}
      {...(data ? listeners : undefined)}
      className={cn(className, data && 'cursor-grab', isDragging && !data?.resize && 'opacity-40')}
    />
  )
}

/** O que só se ouve. Fica dentro do texto, para o nome do botão conter tudo o que se vê nele. */
export const Said = ({ children }: { children: ReactNode }) => (
  <span className="sr-only w-px!">{children}</span>
)

type BlockProps = {
  placed: Placed<TimedItem>
  /** Tudo o que está marcado no dia, para avisar do que bate. */
  timed: TimedItem[]
  day: string
  fromHour: number
  focused: boolean
}

/** Um item na grade. No dia aberto, o que se sobrepõe fica lado a lado; nos outros, em cascata. */
export function Block({ placed, timed, day, fromHour, focused }: BlockProps) {
  const { clock, timeZone, paint, open } = useBoard()
  const { item, column, columns, stacked, coveredFrom } = placed
  const moment = momentOf(item, day, clock)
  const box = boxOf(item, fromHour)
  const height = Math.max(box.height, 24) - 2
  const short = height < 40
  const cascade = stacked && !focused
  const left = cascade ? column * stackOffset(columns) : column / columns
  const width = cascade ? 1 - left : 1 / columns
  const covered = cascade && coveredFrom !== undefined
  const seen = covered ? Math.min(height, ((coveredFrom - item.start) / 60) * HOUR_PX) : height
  const lines = Math.max(1, Math.floor((seen - 6) / 16))
  const [hit] = item.kind === 'task' || moment === 'past' ? [] : conflictsOf(item, timed, item.key)
  const clash = hit ? `Bate com ${hit.title}` : null
  const place = [placeOf(item), item.kind === 'google' ? 'Google' : ''].filter(Boolean).join(' · ')
  const resize = resizeDataOf(item)
  /** No dia aberto o aviso cabe por extenso; nos outros, só o sinal. */
  const spelled = clash !== null && focused && !short

  return (
    <Draggable
      dragId={`grade:${day}:${item.key}`}
      data={dragDataOf(item)}
      data-item={item.key}
      data-start={item.start}
      data-kind={item.kind}
      data-moment={moment}
      className={cn(
        'group/block absolute flex overflow-hidden rounded-[9px] agenda-item transition-[left,width] duration-(--dur-panel) ease-glass hover:z-3 has-focus-visible:z-3',
        cascade && column > 0 && 'outline-2 outline-agenda',
      )}
      style={{
        ...paintOf(paint(item.workspaceId)),
        top: box.top + 1,
        height,
        left: `calc(${left * 100}% + 3px)`,
        width: `calc(${width * 100}% - 6px)`,
      }}
    >
      {item.kind === 'task' ? (
        <Check task={item.task} small className={short ? '' : 'mt-[3px] self-start'} />
      ) : null}
      <button
        type="button"
        data-open=""
        aria-haspopup="dialog"
        title={`${item.title}, ${spanOf(item, timeZone)}`}
        onClick={() => open(item)}
        className={cn(
          // Em coluna que quebra: o que não cabe na altura vai para uma segunda coluna, fora de vista.
          'flex h-full min-w-0 flex-1 cursor-[inherit] gap-x-6 gap-y-px overflow-hidden rounded-[9px] border-0 bg-transparent p-0 text-left leading-tight text-fg-1 focus-visible:shadow-[inset_0_0_0_2px_var(--blue)]',
          short
            ? 'flex-row items-center gap-x-[7px]'
            : 'flex-col flex-wrap content-start pt-1 pb-[3px] *:w-full',
          item.kind === 'task' ? 'pl-0' : focused ? 'pl-3' : 'pl-[9px]',
          focused ? 'pr-2 text-[14px]' : 'pr-1.5 text-[12.5px]',
          focused && !short && 'pt-1.5',
        )}
      >
        <span
          className={cn(
            '[display:-webkit-box] overflow-hidden wrap-anywhere hyphens-auto [-webkit-box-orient:vertical]',
            short && 'order-1 min-w-0 flex-1',
            moment === 'past' ? 'font-medium text-fg-2' : 'font-semibold',
            item.done && 'text-fg-3! line-through',
          )}
          style={{ WebkitLineClamp: lines }}
        >
          <Said>{kindOf(item)}:</Said>{' '}
          {clash && !spelled ? <span className="text-warning-fg">! </span> : null}
          {item.title}
        </span>{' '}
        {spelled ? (
          <span className="truncate text-[12.5px] font-semibold text-warning-fg">! {clash}</span>
        ) : clash ? (
          <Said>{clash}</Said>
        ) : null}{' '}
        {short && focused ? (
          <span className="shrink-0 text-[12.5px] text-fg-2 tabular">{clockText(item.start)}</span>
        ) : short || covered ? (
          <Said>{spanOf(item, timeZone)}</Said>
        ) : (
          <span className={cn('truncate text-fg-2 tabular', focused ? 'text-[12.5px]' : 'text-[12px]')}>
            {spanOf(item, timeZone)}
            {focused && place ? ` · ${place}` : null}
          </span>
        )}
      </button>
      {resize ? (
        <Draggable
          as="span"
          dragId={`borda:${day}:${item.key}`}
          data={resize}
          data-resize=""
          className="absolute inset-x-0 bottom-0 h-[9px] cursor-ns-resize! after:absolute after:bottom-0.5 after:left-1/2 after:h-[3px] after:w-[22px] after:-translate-x-1/2 after:rounded-full after:bg-fg-1/55 after:opacity-0 group-hover/block:after:opacity-100"
        />
      ) : null}
    </Draggable>
  )
}

const CHIP_NOTE: Partial<Record<DayChip['kind'], string>> = {
  milestone: 'Marco',
  event: 'Dia inteiro',
  google: 'Google',
}

/** Prazo, marco ou dia inteiro. `large` é a linha de 48 px do celular. */
export function Chip({ chip, day, large = false }: { chip: DayChip; day: string; large?: boolean }) {
  const { paint, open } = useBoard()
  return (
    <Draggable
      dragId={`prazo:${day}:${chip.key}`}
      data={large ? null : dragDataOf(chip)}
      data-item={chip.key}
      style={paintOf(paint(chip.workspaceId))}
      className={cn(
        'flex w-full min-w-0 items-center hover:bg-hover',
        large ? 'min-h-12 rounded-card bg-fill inset-ring inset-ring-line' : 'min-h-7 rounded-[9px]',
      )}
    >
      {chip.kind === 'task' ? (
        <Check task={chip.task} small={!large} className={large ? 'size-12' : ''} />
      ) : null}
      <button
        type="button"
        data-open=""
        aria-haspopup="dialog"
        title={large ? undefined : chip.title}
        onClick={() => open(chip)}
        className={cn(
          'flex min-w-0 flex-1 cursor-[inherit] items-center self-stretch rounded-[inherit] border-0 bg-transparent text-left focus-visible:shadow-[inset_0_0_0_2px_var(--blue)]',
          large ? 'gap-2.5 px-3.5 text-[14.5px]' : 'gap-1.5 px-1 text-[12.5px]',
          chip.kind === 'task' && 'pl-0',
          chip.done ? 'text-fg-3 line-through' : 'text-fg-1',
        )}
      >
        {chip.kind === 'milestone' ? <Diamond /> : chip.kind === 'task' ? null : <Dot />}
        <span className="min-w-0 truncate">
          <Said>{chipKind(chip)}:</Said> {chip.title}
        </span>
        {large && CHIP_NOTE[chip.kind] ? (
          // Quem ouve a tela já ouviu isso no começo do nome.
          <span aria-hidden="true" className="ml-auto shrink-0 text-[13px] text-fg-3">
            {CHIP_NOTE[chip.kind]}
          </span>
        ) : null}
      </button>
    </Draggable>
  )
}
