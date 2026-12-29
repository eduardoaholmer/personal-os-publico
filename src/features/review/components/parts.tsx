import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { weekdayShort } from '@/lib/dates'

import { dayNumber } from '../words'

/** "seg 21". Hoje em amarelo. */
export function DayName({ day, today, className }: { day: string; today: string; className?: string }) {
  const now = day === today
  return (
    <span
      className={cn(
        'flex w-[62px] shrink-0 items-baseline text-[13px] whitespace-nowrap',
        now ? 'text-lume' : 'text-fg-2',
        className,
      )}
    >
      {weekdayShort(day)}{' '}
      <b
        className={cn(
          'ml-1.5 min-w-5 text-right font-display text-[15px] font-semibold tabular',
          now ? 'text-lume' : 'text-fg-1',
        )}
      >
        {dayNumber(day)}
      </b>
    </span>
  )
}

/** Marco: o losango. Cheio é concluído; contorno vermelho, atrasado. */
export const Diamond = ({ late = false, className }: { late?: boolean; className?: string }) => (
  <i
    aria-hidden="true"
    className={cn(
      'mx-[3px] block size-[9px] shrink-0 rotate-45 rounded-[2px]',
      late ? 'inset-ring-[1.5px] inset-ring-danger' : 'bg-violet-soft',
      className,
    )}
  />
)

/** Quanto o dia já tem: cheio é compromisso, contorno é tarefa ou marco. */
export function Load({ items, dots = false }: { items: { key: string; event: boolean }[]; dots?: boolean }) {
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 gap-[3px]', dots && 'h-1.5 justify-center')}>
      {items.slice(0, dots ? 4 : 7).map((item) => (
        <i
          key={item.key}
          className={cn(
            'block rounded-full',
            dots ? 'size-[5px]' : 'h-[18px] w-1.5',
            item.event ? 'bg-agenda-bar' : 'inset-ring-[1.4px] inset-ring-violet-soft/80',
          )}
        />
      ))}
    </span>
  )
}

/** O lugar do que ainda não veio: na primeira semana e enquanto carrega. */
export const Dashes = () => (
  <i aria-hidden="true" className="block w-16 border-0 border-t-[1.5px] border-dashed border-link/25" />
)

export const Quiet = ({ children }: { children: ReactNode }) => (
  <span className="text-[13px] text-fg-3">{children}</span>
)

export const textButton =
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-item border-0 bg-transparent px-2 text-[13.5px] ' +
  'font-medium whitespace-nowrap text-link no-underline hover:bg-hover focus-visible:shadow-focus'

/** Cabeçalho de um dos lados: as datas, quantas e o que dá para fazer. */
export function ZoneHeader({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children?: ReactNode
}) {
  return (
    <header className="flex min-h-11 items-center gap-2">
      <h2 className="m-0 font-display text-widget whitespace-nowrap">{title}</h2>
      {note ? (
        <p className="m-0 min-w-0 truncate text-[13px] text-fg-2 min-[73.75rem]:max-[83.18rem]:sr-only">
          {note}
        </p>
      ) : null}
      <div className="-mr-2 ml-auto flex">{children}</div>
    </header>
  )
}

export const rowClass =
  'relative -mx-2.5 flex min-h-[50px] flex-1 items-center gap-2 overflow-hidden rounded-control border-0 bg-transparent px-2.5 py-1 text-left text-fg-1 max-md:min-h-[52px] min-[83.1875rem]:gap-3'
