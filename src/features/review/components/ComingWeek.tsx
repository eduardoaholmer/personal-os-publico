import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { Popover } from '@/components/ui'
import { DayList } from '@/features/calendar'
import { cn } from '@/lib/cn'

import { type ComingDay, type Review } from '../hooks'
import { weekLabel } from '../logic'
import { type Landed } from '../useDecide'
import { count, dayTitle, listOf } from '../words'
import { Dashes, DayName, Load, Quiet, rowClass, textButton, ZoneHeader } from './parts'

type Props = {
  review: Review
  /** O dia sugerido para o que está em pauta. */
  best: string | null
  /** O motivo, em uma ou duas palavras. */
  why: string | undefined
  /** O dia sob o bilhete arrastado. */
  over: string | null
  landed: Landed | null
  /** Há algo para decidir: tocar no dia passa para ele. Sem isso, o dia mostra o que tem. */
  onPass: ((day: string) => void) | null
  className?: string
}

/** A semana que recebe: cada dia com o que já tem. */
export function ComingWeek({ review, best, why, over, landed, onPass, className }: Props) {
  const { coming, planned, today, timeZone, calendar } = review
  const [open, setOpen] = useState<string | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const chosen = coming.find((day) => day.day === open)
  const total = new Set(coming.flatMap((day) => day.list.map((item) => item.key))).size
  const first = coming.find((day) => !day.over)?.day ?? planned

  return (
    <section aria-label="A semana que vem" className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <ZoneHeader title={weekLabel(planned)} note={total ? count(total, 'marcada', 'marcadas') : undefined}>
        <Link to={`/calendario?dia=${first}`} className={textButton}>
          Ver calendário
        </Link>
      </ZoneHeader>
      <ol className="m-0 flex flex-1 list-none flex-col p-0">
        {coming.map((day) => (
          <li key={day.day} className="flex flex-1 border-t border-divider">
            {day.over ? (
              <div className={cn(rowClass, 'opacity-45')}>
                <DayName day={day.day} today={today} />
                <Quiet>já passou</Quiet>
              </div>
            ) : (
              <button
                type="button"
                data-drop={day.day}
                aria-haspopup={onPass ? undefined : 'dialog'}
                onClick={(event) => {
                  // O segundo toque de um toque duplo cairia já na próxima.
                  if (event.detail > 1) return
                  if (onPass) return onPass(day.day)
                  anchor.current = event.currentTarget
                  setOpen(day.day)
                }}
                className={cn(
                  rowClass,
                  'focus-visible:shadow-focus',
                  onPass
                    ? 'cursor-copy hover:bg-drop hover:inset-ring-[1.5px] hover:inset-ring-lume-line'
                    : 'cursor-pointer hover:bg-hover',
                  over === day.day && 'bg-drop inset-ring-[1.5px] inset-ring-lume-line',
                )}
              >
                {landed?.day === day.day ? (
                  <i
                    key={landed.at}
                    aria-hidden="true"
                    className="absolute inset-0 animate-arrive rounded-control"
                  />
                ) : null}
                {onPass ? <span className="sr-only">Passar para</span> : null}{' '}
                <DayName day={day.day} today={today} />
                <span className="sr-only">: {listOf(day.list.map((i) => i.title)) || 'nada marcado'}</span>
                <What day={day} landed={landed} blank={review.empty} />
                {onPass && best === day.day ? (
                  <span
                    aria-hidden="true"
                    className="shrink-0 rounded-full bg-led-cool px-[9px] py-[3px] text-[12.5px] font-semibold text-on-light"
                  >
                    {why}
                  </span>
                ) : null}
                {day.list.length ? <Load items={day.list} /> : null}
              </button>
            )}
          </li>
        ))}
      </ol>
      <Popover
        open={Boolean(chosen)}
        onClose={() => setOpen(null)}
        title={chosen ? dayTitle(chosen.day) : ''}
        anchor={anchor}
        beside
      >
        {chosen?.list.length ? (
          <DayList
            day={chosen.items}
            today={today}
            timeZone={timeZone}
            googleEnabled={calendar.google.enabled}
          />
        ) : (
          <p className="m-0 pb-2 text-[13.5px] text-fg-2">Nada marcado neste dia.</p>
        )}
      </Popover>
    </section>
  )
}

/** O primeiro item do dia, ou o que acabou de chegar nele. */
function What({ day, landed, blank }: { day: ComingDay; landed: Landed | null; blank: boolean }) {
  const fresh = landed?.day === day.day ? day.list.find((item) => landed.keys.includes(item.key)) : undefined
  const item = fresh ?? day.list[0]
  if (!item)
    return (
      <span aria-hidden="true" className="flex min-w-0 flex-1">
        {blank ? <Dashes /> : <Quiet>nada marcado</Quiet>}
      </span>
    )
  return (
    <span aria-hidden="true" className="min-w-0 flex-1 text-[13.5px] leading-[1.4]">
      <span className={cn('block truncate', fresh && 'font-semibold text-lume')}>
        {item.time ? `${item.time} ` : ''}
        {item.title}
      </span>
      {day.list.length > 1 ? (
        <span className="block text-[12.5px] text-fg-3">e mais {day.list.length - 1}</span>
      ) : null}
    </span>
  )
}
