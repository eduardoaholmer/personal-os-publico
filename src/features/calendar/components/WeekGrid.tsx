import { useDroppable } from '@dnd-kit/core'
import { type CSSProperties, type MouseEvent, useRef } from 'react'

import { IconPlus, Pane, Skeleton } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { relativeDayLong, weekdayName, weekdayShort } from '@/lib/dates'
import { clockText, spanText } from '@/lib/duration'

import { paintOf, useBoard } from '../board'
import { type DropData, useDropPreview } from '../drag'
import { type DayWindow, deadlinesOf, freeMinutes, gapsOf, minutesBySpace, startIn } from '../free'
import { busyMinutes, type DayItems } from '../items'
import { boxOf, HOUR_PX, hourRange, layoutDay } from '../week'
import { busyText, dayName, freeText } from '../words'
import { Block, Chip, Dot, Said } from './blocks'
import { Tray } from './Tray'

type Props = {
  week: DayItems[]
  focus: string
  spaces: { id: string; name: string }[]
  waiting: Task[]
  loading: boolean
}

const cell = 'border-l border-divider'

/** A semana em horas, com o dia escolhido mais largo. A página rola; dias, prazos e bandeja ficam. */
export function WeekGrid({ week, focus, spaces, waiting, loading }: Props) {
  const { clock, window } = useBoard()
  const { from, to } = hourRange(week.flatMap((d) => d.timed))
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const y = (minutes: number) => ((minutes - from * 60) / 60) * HOUR_PX
  const live =
    week.some((d) => d.day === clock.today) && clock.minutes >= from * 60 && clock.minutes < to * 60
  const columns: CSSProperties = {
    gridTemplateColumns: `52px ${week.map(({ day }) => (day === focus ? 'minmax(0,2.15fr)' : 'minmax(0,1fr)')).join(' ')}`,
  }
  const row = 'grid transition-[grid-template-columns] duration-(--dur-panel) ease-glass'
  const deadlines = week.map((d) => deadlinesOf(d, clock.today))

  return (
    <Pane aria-label="Semana" data-grid="" className="gap-0! overflow-clip p-0!">
      <Legend week={week} spaces={spaces} loading={loading} />
      <div data-grid-head="" className="sticky top-0 z-8 border-y border-divider bg-agenda">
        <div className={row} style={columns}>
          <span aria-hidden="true" />
          {week.map((d) => (
            <DayHead key={d.day} day={d} focused={d.day === focus} loading={loading} />
          ))}
        </div>
        {deadlines.some((list) => list.length > 0) ? (
          <div className={row} style={columns}>
            <span className="self-center pr-[9px] text-right text-[12px] text-fg-3">prazos</span>
            {week.map(({ day }, i) => (
              <Deadlines key={day} day={day} chips={deadlines[i] ?? []} focused={day === focus} />
            ))}
          </div>
        ) : null}
      </div>
      <div className={cn(row, 'relative')} style={{ ...columns, height: hours.length * HOUR_PX }}>
        {live ? (
          <i
            aria-hidden="true"
            className="pointer-events-none absolute right-0 left-[52px] h-px bg-lume/30"
            style={{ top: y(clock.minutes) }}
          />
        ) : null}
        <div aria-hidden="true" className="relative pr-[9px] text-right text-[12px] text-fg-3 tabular">
          {live ? (
            <b
              data-now=""
              className="absolute right-1.5 -translate-y-1/2 text-[12.5px] font-semibold text-lume"
              style={{ top: y(clock.minutes) }}
            >
              {clockText(clock.minutes)}
            </b>
          ) : null}
          {hours.map((hour, i) => (
            <span key={hour} className="block -translate-y-2" style={{ height: HOUR_PX }}>
              {i === 0 || (live && Math.abs(hour * 60 - clock.minutes) < 14) ? '' : `${hour}:00`}
            </span>
          ))}
        </div>
        {week.map((d, i) => (
          <DayColumn
            key={d.day}
            day={d}
            focused={d.day === focus}
            from={from}
            to={to}
            window={window}
            loading={loading ? i : null}
          />
        ))}
      </div>
      <Tray tasks={waiting} loading={loading} />
    </Pane>
  )
}

/** Horas marcadas em cada espaço. É também a legenda das cores. */
function Legend({ week, spaces, loading }: Pick<Props, 'week' | 'spaces' | 'loading'>) {
  const { paint } = useBoard()
  const minutes = minutesBySpace(week)
  const shown = [...spaces, { id: 'google', name: 'Google' }].filter(({ id }) => minutes.get(id))
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-[22px] pt-3.5 pb-3 text-[13px] text-fg-2">
      {shown.length ? (
        <ul aria-label="Horas por espaço" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0">
          {shown.map(({ id, name }) => (
            <li
              key={id}
              className="flex items-center gap-2 whitespace-nowrap"
              style={paintOf(paint(id === 'google' ? null : id))}
            >
              <Dot />
              {name}{' '}
              <b className="font-semibold text-fg-1 tabular">{spanText(Math.round(minutes.get(id) ?? 0))}</b>
            </li>
          ))}
        </ul>
      ) : (
        <span>{loading ? <Skeleton className="h-4 w-56" /> : 'Nada marcado nesta semana'}</span>
      )}
      <span className="ml-auto text-fg-3 max-xl:hidden">
        Toque num dia para abrir. Arraste para mudar o horário.
      </span>
    </div>
  )
}

function DayHead({ day: d, focused, loading }: { day: DayItems; focused: boolean; loading: boolean }) {
  const { clock, window, focusDay } = useBoard()
  const { day } = d
  const today = day === clock.today
  const past = day < clock.today
  const busy = Math.round(busyMinutes(d))
  const free = freeMinutes(d, clock, window)
  const room = past ? (busy ? busyText(busy) : 'nada marcado') : free ? freeText(free) : 'sem folga'
  return (
    <button
      type="button"
      data-day={day}
      aria-pressed={focused}
      aria-current={today ? 'date' : undefined}
      onClick={() => focusDay(day)}
      className={cn(
        cell,
        'flex min-h-[54px] min-w-0 cursor-pointer flex-wrap content-center items-baseline gap-x-[7px] border-y-0 border-r-0 px-2 pt-[9px] pb-2 text-left text-[12.5px] leading-tight text-fg-3 hover:bg-hover focus-visible:shadow-[inset_0_0_0_2px_var(--blue)] xl:px-2.5',
        focused ? 'bg-fg-1/5' : 'bg-transparent',
      )}
    >
      <span
        className={cn(
          'font-display leading-none font-semibold tabular',
          focused ? 'text-[22px]' : 'text-[19px]',
          today ? 'text-lume' : past ? 'text-fg-2' : 'text-fg-1',
        )}
      >
        <Said>{relativeDayLong(day, clock.today)}:</Said> {Number(day.slice(8))}
      </span>{' '}
      <span
        className={cn('truncate', focused && 'text-[14px]', today ? 'text-lume' : focused && 'text-fg-1')}
      >
        {focused
          ? `${today ? 'hoje, ' : ''}${weekdayName(day).toLocaleLowerCase('pt-BR')}`
          : weekdayShort(day)}
      </span>{' '}
      <span className={cn('w-full truncate', focused ? 'text-[12px]' : 'text-[11.5px] xl:text-[12px]')}>
        {loading ? '\u00a0' : past && busy && !focused ? <Narrow text={room} /> : room}
      </span>
    </button>
  )
}

/** "1h45 marcadas"; na coluna mais estreita, só "1h45". */
function Narrow({ text }: { text: string }) {
  const [time = '', word] = text.split(' ').length > 2 ? [text] : text.split(' ')
  return (
    <>
      {time}
      {word ? <span className="max-xl:hidden"> {word}</span> : null}
    </>
  )
}

/** Quantos prazos cabem numa coluna estreita. */
const SHOWN = 2

function Deadlines({
  day,
  chips,
  focused,
}: {
  day: string
  chips: ReturnType<typeof deadlinesOf>
  focused: boolean
}) {
  const { clock, focusDay } = useBoard()
  const hidden = focused ? 0 : Math.max(0, chips.length - SHOWN)
  return (
    <div className={cn(cell, 'flex min-w-0 flex-col gap-0.5 px-1 pt-[5px] pb-1.5', focused && 'bg-fg-1/5')}>
      {chips.length ? (
        <ul
          aria-label={`Prazos e dia inteiro de ${dayName(day, clock.today)}`}
          className="m-0 flex list-none flex-col gap-0.5 p-0"
        >
          {chips.slice(0, chips.length - hidden).map((chip) => (
            <li key={chip.key}>
              <Chip chip={chip} day={day} />
            </li>
          ))}
        </ul>
      ) : null}
      {hidden ? (
        <button
          type="button"
          aria-label={`Mais ${hidden} em ${dayName(day, clock.today)}`}
          onClick={() => focusDay(day)}
          className="min-h-[26px] cursor-pointer self-start rounded-lg border-0 bg-transparent px-1.5 text-[12px] text-fg-2 hover:bg-hover focus-visible:shadow-focus"
        >
          +{hidden}
        </button>
      ) : null}
    </div>
  )
}

type ColumnProps = {
  day: DayItems
  focused: boolean
  from: number
  to: number
  window: DayWindow
  /** Enquanto carrega, a ordem da coluna: cada uma mostra ossos diferentes. */
  loading: number | null
}

const BONES = [
  [40, 60],
  [170, 90],
  [330, 48],
]

/** Um dia da grade: o que está fora do horário, os vãos, os itens, a linha de agora e onde vai cair. */
function DayColumn({ day: d, focused, from, to, window, loading }: ColumnProps) {
  const { clock, create } = useBoard()
  const { day, timed } = d
  const node = useRef<HTMLDivElement | null>(null)
  const { setNodeRef } = useDroppable({
    id: `dia:${day}`,
    data: { day, fromHour: from, node: () => node.current } satisfies DropData,
  })
  const preview = useDropPreview(day)
  const y = (minutes: number) => ((minutes - from * 60) / 60) * HOUR_PX
  const today = day === clock.today
  const height = (to - from) * HOUR_PX
  const elapsed = today ? Math.min(Math.max(clock.minutes, window.start), window.end) : window.start

  function onEmpty(event: MouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const top = event.clientY - event.currentTarget.getBoundingClientRect().top
    create(day, from * 60 + Math.floor((top / HOUR_PX) * 2) * 30)
  }

  return (
    // Um atalho de ponteiro: pelo teclado, o caminho são os vãos do dia aberto e "+ Evento".
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={(element) => {
        node.current = element
        setNodeRef(element)
      }}
      data-column={day}
      data-from={from}
      onClick={onEmpty}
      className={cn(cell, 'relative cursor-copy agenda-lines', focused && 'bg-fg-1/4')}
    >
      <Shade top={0} height={y(elapsed)} />
      <Shade top={y(window.end)} height={height - y(window.end)} />
      {loading !== null
        ? BONES.slice(loading % 2).map(([top = 0, size]) => (
            <Skeleton
              key={top}
              className="pointer-events-none absolute inset-x-1.5 rounded-[9px]!"
              style={{ top: top + ((loading * 67) % 120), height: size }}
            />
          ))
        : null}
      {focused && loading === null
        ? gapsOf(d, clock, window).map((gap) => {
            const size = y(gap.end) - y(gap.start)
            const text = freeText(gap.end - gap.start)
            return (
              <button
                key={gap.start === elapsed && today ? 'agora' : gap.start}
                type="button"
                aria-label={`${text} às ${clockText(gap.start)}. Marcar algo`}
                onClick={() => create(day, startIn(gap))}
                className="absolute inset-x-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-transparent text-[13px] text-fg-2 hover:bg-link/12 hover:text-fg-1 hover:inset-ring hover:inset-ring-link/40 focus-visible:shadow-focus"
                style={{ top: y(gap.start) + 3, height: size - 6 }}
              >
                {size > 25 ? (
                  // Num vão maior que a tela, o texto acompanha a rolagem, longe do topo e da bandeja.
                  <span className="sticky top-[170px] bottom-[84px] flex items-center gap-2">
                    {text}
                    <IconPlus size={15} className="opacity-70" />
                  </span>
                ) : null}
              </button>
            )
          })
        : null}
      {layoutDay(timed).map((placed) => (
        <Block
          key={placed.item.key}
          placed={placed}
          timed={timed}
          day={day}
          fromHour={from}
          focused={focused}
        />
      ))}
      {today && clock.minutes >= from * 60 && clock.minutes < to * 60 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 z-5 h-0.5 bg-lume shadow-lume before:absolute before:-top-[3px] before:-left-1 before:size-2 before:rounded-full before:bg-lume"
          style={{ top: y(clock.minutes) }}
        />
      ) : null}
      {preview ? (
        <div
          aria-hidden="true"
          data-drop=""
          className="pointer-events-none absolute inset-x-[3px] z-6 rounded-[9px] bg-violet/28 px-2 py-[3px] text-[12.5px] leading-tight font-semibold tabular inset-ring-2 inset-ring-violet"
          style={boxOf(preview, from)}
        >
          {preview.label}
        </div>
      ) : null}
    </div>
  )
}

const Shade = ({ top, height }: { top: number; height: number }) =>
  height > 0 ? (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bg-agenda-off"
      style={{ top, height }}
    />
  ) : null
