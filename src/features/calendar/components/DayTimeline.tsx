import { Fragment, type ReactNode } from 'react'

import { IconPlus, Pane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fullDay } from '@/lib/dates'
import { clockText } from '@/lib/duration'

import { paintOf, useBoard } from '../board'
import { conflictsOf, deadlinesOf, gapsOf, momentOf, startIn } from '../free'
import { type DayItems, type TimedItem } from '../items'
import { kindOf, placeOf, spanOf } from '../labels'
import { freeText } from '../words'
import { Check, Chip, Said } from './blocks'

/** O dia no celular: compromissos, vãos e a hora de agora, na ordem em que acontecem. */
export function DayTimeline({ day: d, loading }: { day: DayItems; loading: boolean }) {
  const { clock, window, create } = useBoard()
  const { day, timed } = d
  const today = day === clock.today
  const chips = deadlinesOf(d, clock.today)
  const running = timed.some((item) => !item.done && momentOf(item, day, clock) === 'now')

  const rows: { at: number; key: string; node: ReactNode }[] = [
    ...timed.map((item) => ({
      at: item.start,
      key: item.key,
      node: (
        <Row at={clockText(item.start)}>
          <Item item={item} timed={timed} day={day} />
        </Row>
      ),
    })),
    ...gapsOf(d, clock, window).map((gap) => {
      const text = freeText(gap.end - gap.start)
      const fromNow = today && gap.start === clock.minutes
      return {
        at: gap.start,
        key: `vao:${fromNow ? 'agora' : gap.start}`,
        node: (
          <Row at={fromNow ? '' : clockText(gap.start)}>
            <button
              type="button"
              aria-label={`${text} às ${clockText(gap.start)}. Marcar algo`}
              onClick={() => create(day, startIn(gap))}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border-0 bg-transparent px-3.5 text-[14px] text-fg-2 inset-ring inset-ring-divider hover:bg-hover focus-visible:shadow-focus"
              style={{ minHeight: Math.round(46 + Math.min(44, (gap.end - gap.start) / 8)) }}
            >
              {text}
              <IconPlus size={16} className="opacity-70" />
            </button>
          </Row>
        ),
      }
    }),
    // No meio de um compromisso, quem diz que é agora é o próprio.
    ...(today && !running
      ? [
          {
            at: clock.minutes - 0.5,
            key: 'agora',
            node: (
              <li className="grid grid-cols-[46px_minmax(0,1fr)] items-center gap-2" data-now="">
                <span className="text-right text-[13px] font-semibold text-lume tabular">
                  <span className="sr-only">Agora, </span>
                  {clockText(clock.minutes)}
                </span>
                <i aria-hidden="true" className="h-0.5 rounded-full bg-lume shadow-lume" />
              </li>
            ),
          },
        ]
      : []),
  ].sort((a, b) => a.at - b.at)

  return (
    <Pane aria-label="Agenda do dia" className="max-md:px-3.5!">
      <h2 className="sr-only">{fullDay(day)}</h2>
      {loading ? (
        <div className="flex flex-col gap-2">
          {[58, 90, 58].map((height, i) => (
            <Skeleton key={i} className="w-full rounded-card!" style={{ height }} />
          ))}
        </div>
      ) : (
        <>
          {chips.length ? (
            <ul aria-label="Prazos e dia inteiro" className="m-0 flex list-none flex-col gap-1.5 p-0">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <Chip chip={chip} day={day} large />
                </li>
              ))}
            </ul>
          ) : null}
          {rows.length ? (
            <ul aria-label="Horários" className="m-0 flex list-none flex-col gap-1.5 p-0">
              {rows.map(({ key, node }) => (
                <Fragment key={key}>{node}</Fragment>
              ))}
            </ul>
          ) : chips.length ? null : (
            <p className="m-0 py-2 text-[14px] text-fg-2">Nada marcado neste dia.</p>
          )}
        </>
      )}
    </Pane>
  )
}

const Row = ({ at, children }: { at: string; children: ReactNode }) => (
  <li className="grid grid-cols-[46px_minmax(0,1fr)] gap-2">
    <span aria-hidden="true" className="pt-2.5 text-right text-[13px] text-fg-3 tabular">
      {at}
    </span>
    {children}
  </li>
)

function Item({ item, timed, day }: { item: TimedItem; timed: TimedItem[]; day: string }) {
  const { clock, timeZone, paint, open } = useBoard()
  const moment = momentOf(item, day, clock)
  const [hit] = item.kind === 'task' || moment === 'past' ? [] : conflictsOf(item, timed, item.key)
  const clash = hit ? `Bate com ${hit.title}` : null
  const until = `té ${spanOf(item, timeZone).split(' a ')[1] ?? ''}`
  const note = [
    item.kind === 'task'
      ? item.done
        ? '✓ Feita'
        : 'Tarefa'
      : moment === 'now'
        ? `Agora, a${until}`
        : `A${until}`,
    placeOf(item),
    item.kind === 'google' ? 'Google' : '',
  ]
  return (
    <div
      data-item={item.key}
      data-kind={item.kind}
      data-moment={moment}
      className="flex min-h-[58px] items-center rounded-card agenda-item"
      style={paintOf(paint(item.workspaceId))}
    >
      {item.kind === 'task' ? <Check task={item.task} className="h-[58px] w-[46px]" /> : null}
      <button
        type="button"
        data-open=""
        aria-haspopup="dialog"
        onClick={() => open(item)}
        className={cn(
          'flex min-h-[58px] min-w-0 flex-1 cursor-pointer flex-col justify-center gap-0.5 rounded-card border-0 bg-transparent py-[9px] pr-3.5 text-left text-fg-1 focus-visible:shadow-[inset_0_0_0_2px_var(--blue)]',
          item.kind === 'task' ? 'pl-0' : 'pl-[15px]',
        )}
      >
        <span
          className={cn(
            'line-clamp-2 text-[15px] leading-snug wrap-anywhere',
            moment === 'past' ? 'font-medium text-fg-2' : 'font-semibold',
            item.done && 'text-fg-3! line-through',
          )}
        >
          <Said>{kindOf(item)}:</Said> {item.title}
        </span>{' '}
        <Said>{clockText(item.start)}</Said>{' '}
        <span aria-hidden={item.kind === 'task'} className="text-[13px] text-fg-2 tabular">
          {note.filter(Boolean).join(' · ')}
        </span>{' '}
        {clash ? <span className="text-[13px] font-semibold text-warning-fg">! {clash}</span> : null}
      </button>
    </div>
  )
}
