import { cn } from '@/lib/cn'
import { relativeDayLong, weekdayShort } from '@/lib/dates'
import { spanText } from '@/lib/duration'
import { Pane } from '@/components/ui'

import { paintOf, useBoard } from '../board'
import { busyMinutes, type DayChip, type DayItems, type TimedItem } from '../items'
import { chipName, itemName } from '../labels'
import { count } from '../words'
import { Dot, Said } from './blocks'

/** A régua do dia vai das 7h às 23h. */
const FROM = 7 * 60
const LENGTH = 16 * 60
const SHOWN = 2

const isTimed = (item: TimedItem | DayChip): item is TimedItem => 'startsAt' in item

type Props = {
  /** 42 dias, em ordem. */
  days: DayItems[]
  /** "2026-12": os dias de fora ficam mais apagados. */
  month: string
  loading: boolean
}

/** O mês: a forma de cada dia numa régua e, no computador, os dois primeiros itens. */
export function MonthGrid({ days, month, loading }: Props) {
  const rows = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7))
  return (
    <Pane aria-label="Mês" aria-busy={loading} className="gap-0! overflow-clip p-0!">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {days.slice(0, 7).map(({ day }) => (
              <th
                key={day}
                scope="col"
                className="px-3 pt-3 pb-2.5 text-left text-[12.5px] font-normal text-fg-3 max-md:px-0 max-md:text-center"
              >
                {weekdayShort(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]?.day}>
              {row.map((d) => (
                <Day key={d.day} day={d} outside={d.day.slice(0, 7) !== month} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Pane>
  )
}

function Day({ day: d, outside }: { day: DayItems; outside: boolean }) {
  const { clock, timeZone, paint, open, focusDay } = useBoard()
  const items = [...d.chips, ...d.timed]
  const busy = Math.round(busyMinutes(d))
  const today = d.day === clock.today
  return (
    <td
      className={cn(
        'relative h-[66px] border-t border-l border-divider p-0 align-top first:border-l-0 hover:bg-hover md:h-28',
        today && 'bg-lume/6',
      )}
    >
      <div className="flex min-w-0 flex-col gap-[3px] px-[3px] py-2 max-md:items-center max-md:gap-1.5 md:px-[7px]">
        <button
          type="button"
          data-day={d.day}
          aria-current={today ? 'date' : undefined}
          onClick={() => focusDay(d.day)}
          // A célula inteira abre o dia; os itens ficam por cima.
          className="flex w-full cursor-pointer items-baseline justify-between border-0 bg-transparent px-[3px] py-0 text-left after:absolute after:inset-0 focus-visible:shadow-none focus-visible:after:shadow-[inset_0_0_0_2px_var(--blue)] max-md:justify-center"
        >
          <span
            className={cn(
              'font-display text-[15px] font-semibold tabular',
              today ? 'font-bold text-lume' : outside ? 'text-fg-3' : 'text-fg-1',
            )}
          >
            <Said>{relativeDayLong(d.day, clock.today)}:</Said> {Number(d.day.slice(8))}
          </span>{' '}
          {busy ? (
            <span className="text-[12px] text-fg-3 tabular max-md:hidden">{spanText(busy)}</span>
          ) : null}{' '}
          <Said>{items.length ? count(items.length, 'item', 'itens') : 'nada marcado'}</Said>
        </button>
        <span
          aria-hidden="true"
          className={cn(
            'relative mx-[3px] mt-0.5 mb-1 h-[7px] overflow-hidden rounded-full bg-fg-1/7 max-md:m-0 max-md:h-1.5 max-md:w-[calc(100%-8px)]',
            outside && 'opacity-60',
          )}
        >
          {d.timed.map((item) => (
            <i
              key={item.key}
              className="absolute inset-y-0 min-w-[3px] rounded-full bg-(--c)"
              style={{
                ...paintOf(paint(item.workspaceId)),
                left: `${((item.start - FROM) / LENGTH) * 100}%`,
                width: `${((item.end - item.start) / LENGTH) * 100}%`,
              }}
            />
          ))}
        </span>
        {items.length ? (
          <ul className="m-0 flex min-w-0 list-none flex-col p-0 max-md:hidden">
            {items.slice(0, SHOWN).map((item) => {
              const late = item.kind === 'task' && !item.done && d.day < clock.today
              return (
                <li key={item.key} data-item={item.key} style={paintOf(paint(item.workspaceId))}>
                  <button
                    type="button"
                    data-open=""
                    aria-haspopup="dialog"
                    aria-label={`${isTimed(item) ? itemName(item, timeZone) : chipName(item)}${late ? ', atrasada' : ''}`}
                    onClick={() => open(item)}
                    className="relative z-1 flex min-h-6 w-full cursor-pointer items-center gap-1.5 rounded-[7px] border-0 bg-transparent px-1 text-left text-[12.5px] text-fg-2 hover:bg-fill-active hover:text-fg-1 focus-visible:shadow-focus"
                  >
                    <Dot className={cn('size-1.5', item.kind === 'milestone' && 'rotate-45 rounded-none')} />
                    <span className="min-w-0 truncate">
                      {late ? <span className="font-semibold text-danger-soft">! </span> : null}
                      {item.done ? '✓ ' : ''}
                      {item.title}
                    </span>
                  </button>
                </li>
              )
            })}
            {items.length > SHOWN ? (
              <li aria-hidden="true" className="px-1 text-[12px] text-fg-3">
                +{items.length - SHOWN}
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </td>
  )
}
