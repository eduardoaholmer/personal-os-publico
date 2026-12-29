import { IconCalendar, IconCloud, IconTasks } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type DayChip, type TimedItem } from '../items'
import { CHIP_LABEL, KIND_LABEL, timeRange } from '../labels'

export function KindIcon({ kind }: { kind: TimedItem['kind'] | DayChip['kind'] }) {
  if (kind === 'task') return <IconTasks size={13} className="shrink-0" />
  if (kind === 'google') return <IconCloud size={13} className="shrink-0" />
  if (kind === 'milestone')
    return (
      <span aria-hidden="true" className="shrink-0 text-[11px] leading-none">
        ◆
      </span>
    )
  return <IconCalendar size={13} className="shrink-0" />
}

/** Barra de cor: o espaço do item ou, no Google, a cor da agenda (vem do dado). */
export function ColorBar({
  item,
  dot,
}: {
  item: TimedItem | DayChip
  dot: (workspaceId: string | null) => string
}) {
  if (item.kind === 'google')
    return (
      <span
        aria-hidden="true"
        className={cn('w-[3px] shrink-0 self-stretch rounded-full', !item.google.color && 'bg-fg-3')}
        style={item.google.color ? { backgroundColor: item.google.color } : undefined}
      />
    )
  return (
    <span
      aria-hidden="true"
      className={cn('w-[3px] shrink-0 self-stretch rounded-full', dot(item.workspaceId))}
    />
  )
}

type ChipProps = {
  chip: DayChip
  dot: (workspaceId: string | null) => string
  onClick: () => void
}

export function ChipButton({ chip, dot, onClick }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${CHIP_LABEL[chip.kind]}: ${chip.done ? '✓ ' : ''}${chip.title}`}
      className="flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-md px-3 text-left text-ui glass hover:bg-hover focus-visible:shadow-focus"
    >
      <ColorBar item={chip} dot={dot} />
      <KindIcon kind={chip.kind} />
      <span className={cn('min-w-0 flex-1 truncate', chip.done && 'text-fg-3 line-through')}>
        {chip.done ? '✓ ' : ''}
        {chip.title}
      </span>
    </button>
  )
}

type TimedProps = {
  item: TimedItem
  dot: (workspaceId: string | null) => string
  timeZone: string
  onClick: () => void
  className?: string
}

/** Item com horário em linha: "10:00–11:00 | Dentista". O nome acessível é o próprio texto. */
export function TimedItemButton({ item, dot, timeZone, onClick, className }: TimedProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full items-center gap-3 text-left focus-visible:shadow-focus', className)}
    >
      <ColorBar item={item} dot={dot} />
      <span className={cn('min-w-0 flex-1 truncate text-ui', item.done && 'text-fg-3 line-through')}>
        <span className="sr-only">{KIND_LABEL[item.kind]}:</span> {item.done ? '✓ ' : ''}
        {item.title}
      </span>
      {/* Depois do título no DOM, para o nome ler bem; antes dele na tela. */}
      <span className="order-first w-[86px] shrink-0 text-caption text-fg-2 tabular">
        <span className="sr-only">,</span> {timeRange(item, timeZone)}
      </span>
      <KindIcon kind={item.kind} />
    </button>
  )
}
