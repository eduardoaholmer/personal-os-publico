import { type CSSProperties, useRef, useState } from 'react'

import { cn } from '@/lib/cn'
import { useWidth } from '@/lib/useWidth'

import {
  hourMarks,
  hourText,
  type Label,
  labelsOf,
  markOf,
  type Moment,
  momentOf,
  placeOf,
  rulerStart,
  ticksOf,
} from '../day'
import { type DayItem } from '../useDay'

/** Altura de uma linha de etiquetas. */
const LANE = 46

type Props = { items: DayItem[]; now: number; onOpen: (item: DayItem) => void }

/** O dia numa régua: cada traço são quinze minutos. Tela estreita ou dia cheio: vira lista. */
export function DayRuler({ items, now, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useWidth(ref)
  const from = rulerStart(items, now)
  const view = labelsOf(items, now, from, width)
  const at = (minutes: number): CSSProperties => ({ left: `${placeOf(minutes, from) * 100}%` })
  return (
    <div ref={ref} className="flex flex-col">
      {view && items.length ? (
        <ul className="relative isolate m-0 list-none p-0" style={{ height: view.count * LANE }}>
          {view.labels.map((label) => (
            <Pin
              key={label.item.key}
              label={label}
              now={now}
              anchor={placeOf(label.item.start, from) * width}
              width={width}
              onOpen={onOpen}
            />
          ))}
        </ul>
      ) : null}
      <div aria-hidden="true">
        <div className="relative flex h-[30px] items-start justify-between">
          {ticksOf(items, now, from).map(({ hour, past, busy }, i) => (
            <span
              key={i}
              className={cn(
                'w-[2px] shrink-0 rounded-full md:w-[2.6px]',
                hour ? 'h-[26px]' : 'h-[18px]',
                past ? (busy ? 'bg-tick-busy' : 'bg-tick-on') : busy ? 'bg-planned' : 'bg-tick',
              )}
            />
          ))}
          <span
            className="absolute -top-2 h-[42px] w-1 -translate-x-1/2 rounded-full bg-lume shadow-lume"
            style={at(now)}
          />
        </div>
        <div className="relative mt-1 h-[18px] text-[12px] text-fg-3 tabular">
          {hourMarks(now, from, width).map((hour) => (
            <span
              key={hour}
              className={cn(
                'absolute',
                hour * 60 === from ? '' : hour === 24 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={at(hour * 60)}
            >
              {hour}h
            </span>
          ))}
          <span
            className="absolute -translate-x-1/2 font-semibold text-lume"
            style={{ left: `clamp(18px, ${placeOf(now, from) * 100}%, calc(100% - 18px))` }}
          >
            {hourText(now)}
          </span>
        </div>
      </div>
      {view || !items.length ? null : <DayTrack items={items} now={now} onOpen={onOpen} />}
    </div>
  )
}

const Mark = ({ item, now }: { item: DayItem; now: number }) => {
  const mark = markOf(item, now)
  if (!mark) return null
  return (
    <>
      <span aria-hidden="true">{mark} </span>
      <span className="sr-only">{mark === '!' ? 'atrasada, ' : 'feito, '}</span>
    </>
  )
}

const PIN: Record<Moment, string> = {
  past: 'bg-pin-past text-fg-3 inset-ring inset-ring-line hover:text-fg-2',
  late: 'bg-pin-past text-danger-soft inset-ring inset-ring-danger/40 hover:bg-pin',
  now: 'bg-pin-now inset-ring-[1.5px] inset-ring-lume',
  ahead: 'bg-pin inset-ring inset-ring-line-strong hover:bg-pin-hover',
}

function Pin({
  label: { item, lane, left, width: size, short },
  now,
  anchor,
  width,
  onOpen,
}: {
  label: Label<DayItem>
  now: number
  /** O lugar da hora na régua, em px. */
  anchor: number
  width: number
  onOpen: (item: DayItem) => void
}) {
  const moment = momentOf(item, now)
  // Perto do fim do dia a etiqueta cresce para a esquerda e encosta na haste pela direita.
  const pulled = anchor > left + 1
  return (
    <li>
      <span
        aria-hidden="true"
        className="absolute -z-10 w-[1.5px] bg-line-strong"
        style={{ left: Math.min(anchor, width - 1.5), bottom: -4, height: lane * LANE + 14 }}
      />
      <button
        type="button"
        title={`${item.title}, ${hourText(item.start)}`}
        onClick={() => onOpen(item)}
        className={cn(
          'hit-area flex h-9 cursor-pointer items-center gap-2 rounded-item border-0 px-3 text-[13px] font-medium whitespace-nowrap focus-visible:shadow-focus',
          PIN[moment],
        )}
        style={{
          position: 'absolute',
          bottom: lane * LANE + 8,
          maxWidth: size,
          ...(pulled ? { right: width - left - size } : { left }),
        }}
      >
        <span
          className={cn(
            'shrink-0 font-normal tabular',
            moment === 'now' ? 'text-lume' : moment === 'ahead' && 'text-fg-2',
          )}
        >
          <Mark item={item} now={now} />
          {hourText(item.start)}
        </span>
        <span className={short ? 'sr-only' : 'truncate'}>{item.title}</span>
      </button>
    </li>
  )
}

const POINT: Record<Moment, string> = {
  past: 'bg-tick-busy',
  late: 'inset-ring-2 inset-ring-danger',
  now: 'bg-lume shadow-lume',
  ahead: 'inset-ring-2 inset-ring-planned',
}

/** O mesmo dia em lista: o que falta à vista, o que passou recolhido. */
function DayTrack({ items, now, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  const past = items.filter((item) => momentOf(item, now) === 'past')
  const rest = items.filter((item) => momentOf(item, now) !== 'past')
  const line = (item: DayItem) => {
    const moment = momentOf(item, now)
    const dim = moment === 'past' && 'text-fg-3'
    return (
      <li key={item.key} className="border-t border-divider">
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="grid min-h-[54px] w-full cursor-pointer grid-cols-[52px_12px_minmax(0,1fr)] items-center gap-3 rounded-item border-0 bg-transparent p-0 py-2 text-left hover:bg-hover focus-visible:shadow-focus"
        >
          <span
            className={cn(
              'text-[14.5px] tabular',
              moment === 'now' ? 'text-lume' : moment === 'late' ? 'text-danger-soft' : dim || 'text-fg-2',
            )}
          >
            <Mark item={item} now={now} />
            {hourText(item.start)}
          </span>
          <span aria-hidden="true" className={cn('size-3 rounded-full', POINT[moment])} />
          <span className="flex min-w-0 flex-col">
            <span className={cn('text-[14.5px] leading-snug font-medium break-words', dim)}>
              {item.title}
            </span>
            {item.place ? <span className="truncate text-[13px] text-fg-3">{item.place}</span> : null}
          </span>
        </button>
      </li>
    )
  }
  return (
    <ul className="m-0 mt-3.5 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-7 p-0">
      {open ? past.map(line) : null}
      {rest.map(line)}
      {past.length ? (
        <li className="border-t border-divider">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-[54px] w-full cursor-pointer rounded-item border-0 bg-transparent p-0 text-left text-[13.5px] font-medium text-link hover:bg-hover focus-visible:shadow-focus"
          >
            {open
              ? 'Esconder o que passou'
              : past.length === 1
                ? 'Ver o que já passou'
                : `Ver os ${past.length} que já passaram`}
          </button>
        </li>
      ) : null}
    </ul>
  )
}
