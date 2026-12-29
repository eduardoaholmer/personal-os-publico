import { useState } from 'react'

import { Button, Popover, type Anchor } from '@/components/ui'
import { cn } from '@/lib/cn'
import { weekdayShort } from '@/lib/dates'

import { type Review } from '../hooks'
import { type Pending } from '../logic'
import { count, dayNumber, dayWord, dueText } from '../words'
import { Diamond, textButton } from './parts'

type Props = {
  open: boolean
  onClose: () => void
  anchor: Anchor
  review: Review
  queue: Pending[]
  best: string | null
  onPull: (item: Pending) => void
  onPassAll: (day: string) => void
}

/** Todas as atrasadas: decidir uma fora da ordem ou mandar todas para o mesmo dia. */
export function AllLate({ open, onClose, anchor, queue, ...rest }: Props) {
  return (
    <Popover
      open={open}
      onClose={onClose}
      title={count(queue.length, 'atrasada', 'atrasadas')}
      anchor={anchor}
      beside
    >
      <List queue={queue} {...rest} />
    </Popover>
  )
}

function List({ review, queue, best, onPull, onPassAll }: Omit<Props, 'open' | 'onClose' | 'anchor'>) {
  const { coming, today, timeZone } = review
  const [day, setDay] = useState(best)
  const target = coming.some((d) => d.day === day && !d.over) ? day : best
  return (
    <>
      <ul className="m-0 flex max-h-[44dvh] list-none flex-col overflow-y-auto p-0">
        {queue.map((item) => (
          <li
            key={item.key}
            className="flex min-h-12 shrink-0 items-center gap-3 border-t border-divider py-1 first:border-t-0"
          >
            {item.kind === 'milestone' ? (
              <Diamond late />
            ) : (
              <b aria-hidden="true" className="w-[15px] shrink-0 text-center text-[13px] text-danger-soft">
                !
              </b>
            )}
            <span className="min-w-0 flex-1 text-[14px] leading-snug font-medium break-words">
              <span className="line-clamp-2">{item.title}</span>
              <span className="block text-[12.5px] font-normal text-fg-3">
                {item.kind === 'milestone' ? 'Marco, venceu' : 'Venceu'} {dueText(item, today, timeZone)}
              </span>
            </span>
            <button
              type="button"
              className={textButton}
              aria-label={`Decidir ${item.title}`}
              onClick={() => onPull(item)}
            >
              Decidir
            </button>
          </li>
        ))}
      </ul>
      {target ? (
        <>
          <div role="group" aria-label="Passar todas para" className="grid grid-cols-7 gap-1">
            {coming.map((d) => (
              <button
                key={d.day}
                type="button"
                disabled={d.over}
                aria-pressed={d.day === target}
                onClick={() => setDay(d.day)}
                className={cn(
                  'flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-control border-0 px-0 text-[12.5px] text-fg-2 focus-visible:shadow-focus disabled:cursor-default disabled:opacity-40',
                  d.day === target
                    ? 'bg-agenda-bar/20 inset-ring-[1.5px] inset-ring-agenda-bar/70'
                    : 'bg-fill hover:bg-hover',
                )}
              >
                {weekdayShort(d.day)}{' '}
                <b className="font-display text-[15px] font-semibold text-fg-1 tabular">{dayNumber(d.day)}</b>
              </button>
            ))}
          </div>
          <Button onClick={() => onPassAll(target)}>
            Passar as {queue.length} para {target === today ? 'hoje' : dayWord(target)}
          </Button>
        </>
      ) : null}
    </>
  )
}
