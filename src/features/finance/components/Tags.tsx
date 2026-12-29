import { useLayoutEffect, useRef, useState } from 'react'

import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { type Due, type MonthView } from '../logic'
import { dayNumber, daysIn, monthName } from '../months'
import { type Lit } from './cash'
import { Dot } from './Coins'
import { dueState, whenText } from './labels'

const ROW = 36
const TOP = 12
const GAP = 6

const LOOK = {
  paid: 'bg-hang-tag-paid border-line text-fg-2',
  late: 'bg-hang-tag-late border-late-line text-danger-fg',
  today: 'bg-hang-tag-now border-lume-line text-lume',
  open: 'bg-hang-tag border-hang-tag-line text-fg-1',
}

/** As contas do mês, cada uma pendurada no seu dia. */
export function Tags({
  view,
  money,
  todayKey,
  width,
  lit,
  onDue,
}: {
  view: MonthView
  money: MoneyFormat
  todayKey: string
  width: number
  lit: Lit
  onDue: (id: string) => void
}) {
  const box = useRef<HTMLUListElement>(null)
  const [fonts, setFonts] = useState(false)
  const { dues, incomes, month } = view
  const list = [...dues, ...incomes].sort((a, b) => a.day.localeCompare(b.day))
  const sign = list.map((d) => `${d.id}${d.day}${d.paidBy.length}${d.cents}${d.name}`).join()

  // Medidas de antes da fonte chegar deixariam as etiquetas uma em cima da outra.
  useLayoutEffect(() => {
    void document.fonts?.ready.then(() => setFonts(true))
  }, [])

  useLayoutEffect(() => {
    const root = box.current
    if (!root || !width) return
    const days = daysIn(month)
    const ends: number[] = []
    for (const tag of root.children as Iterable<HTMLElement>) {
      const size = tag.offsetWidth
      const center = ((Number(tag.dataset.day) - 0.5) / days) * width
      const left = Math.max(0, Math.min(width - size, center - size / 2))
      let row = ends.findIndex((end) => end + GAP <= left)
      if (row < 0) row = ends.length
      ends[row] = left + size
      const drop = TOP + row * ROW
      tag.style.left = `${left}px`
      tag.style.top = `${drop}px`
      const thread = tag.firstElementChild as HTMLElement
      thread.style.left = `${center - left}px`
      thread.style.height = `${drop}px`
    }
    root.style.height = `${ends.length * ROW + TOP}px`
  }, [sign, month, width, fonts, money.hidden])

  if (!list.length) return <div className="h-4" />
  const off = (due: Due) =>
    (lit === 'bill' && due.kind !== 'bill') || (lit === 'card' && due.kind !== 'invoice')
  return (
    <ul
      ref={box}
      aria-label={`Vencimentos de ${monthName(month)}`}
      className="relative isolate m-0 mt-0.5 mb-2.5 list-none p-0"
    >
      {list.map((due) => {
        const state = dueState(due, todayKey)
        const income = due.kind === 'income'
        return (
          <li
            key={due.id}
            data-day={dayNumber(due.day)}
            className={cn('absolute transition-opacity duration-200', off(due) && 'opacity-25')}
          >
            <span
              aria-hidden="true"
              className={cn('absolute bottom-full -z-1 w-px', state === 'today' ? 'bg-lume' : 'bg-hang')}
            />
            <button
              type="button"
              onClick={() => onDue(due.id)}
              className={cn(
                'relative flex h-7 max-w-[210px] cursor-pointer items-center gap-1.5 rounded-[9px] border border-solid px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-(--dur-hover) after:absolute after:inset-x-0 after:-inset-y-2 hover:bg-hang-tag-hover focus-visible:shadow-focus',
                LOOK[state],
                due.kind === 'invoice' && state === 'open' && 'border-hang-tag-card!',
              )}
            >
              {income ? (
                <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-success" />
              ) : (
                <Dot cash={due.kind === 'invoice' ? 'card' : 'bill'} className="size-[7px]!" />
              )}
              <span className="min-w-0 truncate">
                {state === 'paid' ? '✓ ' : state === 'late' ? '! ' : ''}
                {due.name.replace(/ do cartão$/, '')}
              </span>
              <b className="font-display font-semibold tabular">
                {income ? '+' : ''}
                {money.round(due.cents).replace(/^R\$\s/, '')}
              </b>
              <span className="sr-only">, {whenText(due, todayKey)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
