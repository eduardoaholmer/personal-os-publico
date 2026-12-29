import { useState } from 'react'

import { Button, IconPlus, Pane, RoundCheck } from '@/components/ui'
import { cn } from '@/lib/cn'
import { weekdayShort } from '@/lib/dates'
import { useFocusKeeper } from '@/lib/useFocusKeeper'

import { type MoneyFormat } from '../hooks'
import { type Due, type MonthView } from '../logic'
import { dayNumber, monthName } from '../months'
import { capital, count, dueState, type DueState, whenText } from './labels'
import { PaneTop, TAP, TextButton } from './parts'

/** Quantas contas em aberto cabem antes do "Ver as outras". */
const MOST = 6
const sum = (list: Due[]) => list.reduce((total, d) => total + d.cents, 0)

/** O que falta pagar e receber, na ordem do dia. O que já foi fica recolhido. */
export function Bills({
  view,
  forgotten,
  today,
  money,
  onSettle,
  onUnsettle,
  onOpen,
  onCreate,
  onMonth,
  className,
}: {
  view: MonthView
  /** Contas que ficaram em aberto no mês passado. */
  forgotten: { count: number; month: string } | null
  today: string
  money: MoneyFormat
  onSettle: (due: Due) => void
  onUnsettle: (due: Due) => void
  onOpen: (due: Due) => void
  onCreate: () => void
  onMonth: (month: string) => void
  className?: string
}) {
  // Nulo até a pessoa tocar: sem nada em aberto, as pagas já aparecem.
  const [touched, setSeen] = useState<boolean | null>(null)
  const [all, setAll] = useState(false)
  const refocus = useFocusKeeper()
  const { dues, incomes, month } = view
  const isOpen = (d: Due) => !d.paidBy.length
  const open = dues.filter(isOpen)
  const waiting = incomes.filter(isOpen)
  const paid = dues.filter((d) => !isOpen(d))
  const received = incomes.filter((d) => !isOpen(d))
  const seen = touched ?? !open.length
  const nothing = !dues.length && !incomes.length
  // Esconder uma só não ajuda ninguém.
  const more = open.length > MOST + 1 ? open.length - MOST : 0

  const list = (items: Due[], label: string) => (
    <ul aria-label={label} className="-mx-2.5 my-0 flex list-none flex-col p-0">
      {items.map((due) => (
        <Row
          key={due.kind + due.id}
          {...{ due, today, money, onOpen }}
          onToggle={() => {
            // A linha muda de lista: o foco vai para o botão que mostra as pagas.
            if (isOpen(due)) {
              refocus('[data-pagas]')
              onSettle(due)
            } else {
              refocus(`#pagar-${due.id}`)
              onUnsettle(due)
            }
          }}
        />
      ))}
    </ul>
  )
  const done = [
    paid.length ? `${count(paid.length, 'paga', 'pagas')}, ${money.round(sum(paid))}` : '',
    received.length ? count(received.length, 'recebida', 'recebidas') : '',
  ].filter(Boolean)

  return (
    <Pane as="section" aria-label="Para pagar" className={className}>
      <PaneTop
        title="Para pagar"
        side={
          open.length ? (
            <>
              faltam {money.round(sum(open))}
              <span className="min-[73.75rem]:max-[83.125rem]:hidden">, já fora do livre</span>
            </>
          ) : dues.length ? (
            'tudo pago'
          ) : null
        }
      >
        <TextButton onClick={onCreate}>Nova conta</TextButton>
      </PaneTop>
      {forgotten ? (
        <p className="m-0 -my-1.5 flex flex-wrap items-center gap-x-2 text-[13.5px] text-warning-fg">
          <span className="font-semibold">
            ! {count(forgotten.count, 'conta', 'contas')} de {monthName(forgotten.month)}{' '}
            {forgotten.count === 1 ? 'ficou' : 'ficaram'} em aberto.
          </span>
          <TextButton onClick={() => onMonth(forgotten.month)}>Ver {monthName(forgotten.month)}</TextButton>
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        {nothing ? (
          <div className="flex flex-col items-start gap-3.5">
            <p className="m-0 text-[14.5px] leading-normal text-fg-2">
              Cadastre o que vence todo mês, como aluguel e internet. O app avisa antes e já desconta do que
              está livre.
            </p>
            <Button variant="glass" size="sm" onClick={onCreate}>
              <IconPlus size={14} />
              Cadastrar conta
            </Button>
          </div>
        ) : open.length ? (
          <>
            {list(more && !all ? open.slice(0, MOST) : open, 'Para pagar')}
            {more ? (
              <TextButton aria-expanded={all} className="-my-1.5 self-start" onClick={() => setAll(!all)}>
                {all ? 'Ver menos' : `Ver as outras ${more}`}
              </TextButton>
            ) : null}
          </>
        ) : dues.length ? (
          <p className="m-0 py-3 text-center text-[15px] font-semibold">Tudo pago em {monthName(month)}</p>
        ) : null}
        {waiting.length ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 text-[13.5px] font-semibold text-fg-2">A receber</h3>
            {list(waiting, 'A receber')}
          </div>
        ) : null}
        {done.length ? (
          <>
            <TextButton
              data-pagas=""
              aria-expanded={seen}
              className="-my-1.5 self-start text-left whitespace-normal!"
              onClick={() => setSeen(!seen)}
            >
              <span aria-hidden="true" className="mr-1.5 text-success">
                ✓
              </span>
              {capital(done.join(' e '))}. {seen ? 'Esconder' : 'Ver'}
            </TextButton>
            {seen ? list([...paid, ...received], 'Pagas e recebidas') : null}
          </>
        ) : null}
      </div>
    </Pane>
  )
}

const ROW: Record<DueState, string> = {
  today: 'bg-lume/6 inset-ring inset-ring-lume/25',
  late: 'bg-late-row inset-ring inset-ring-late-row-line',
  open: '',
  paid: '',
}

function Row({
  due,
  today,
  money,
  onToggle,
  onOpen,
}: {
  due: Due
  today: string
  money: MoneyFormat
  onToggle: () => void
  onOpen: (due: Due) => void
}) {
  const state = dueState(due, today)
  const paid = state === 'paid'
  const income = due.kind === 'income'
  const when = whenText(due, today)
  return (
    <li className={cn('flex items-center rounded-card pr-1', ROW[state])}>
      <button
        type="button"
        onClick={() => onOpen(due)}
        className={cn(
          'flex min-h-[58px] min-w-0 flex-1 items-center gap-3.5 rounded-card px-2.5 py-1.5',
          TAP,
        )}
      >
        <DayTile day={due.day} now={state === 'today'} />
        <span className="flex min-w-0 flex-1 items-center gap-3.5 max-[23.375rem]:flex-col max-[23.375rem]:items-start max-[23.375rem]:gap-0">
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block text-[14.5px] leading-[1.3] font-semibold [overflow-wrap:anywhere]',
                paid && 'text-fg-2',
              )}
            >
              {due.name}
            </span>{' '}
            <span
              className={cn(
                'text-[13px]',
                state === 'late'
                  ? 'font-semibold text-danger-fg'
                  : state === 'today'
                    ? 'font-semibold text-lume'
                    : 'text-fg-2',
              )}
            >
              {state === 'late' ? `! ${capital(when)}` : when}
            </span>
          </span>{' '}
          <span
            className={cn(
              'font-display text-[15px] whitespace-nowrap tabular',
              paid ? 'font-medium text-fg-2' : 'font-semibold',
            )}
          >
            {income ? '+ ' : ''}
            {money.round(due.cents)}
          </span>
        </span>
      </button>
      <RoundCheck
        id={`pagar-${due.id}`}
        checked={paid}
        onChange={onToggle}
        label={`${due.name}: ${income ? 'recebido' : 'pago'}`}
      />
    </li>
  )
}

/** O dia numa folhinha: número e dia da semana. */
export const DayTile = ({ day, now }: { day: string; now?: boolean }) => (
  <span
    aria-hidden="true"
    className="flex h-11 w-[42px] shrink-0 flex-col items-center justify-center rounded-item bg-fill-strong text-[12px] leading-[1.15] text-fg-2 inset-ring inset-ring-line"
  >
    <b className={cn('font-display text-[16px] font-semibold tabular', now ? 'text-lume' : 'text-fg-1')}>
      {dayNumber(day)}
    </b>
    {weekdayShort(day).toLowerCase()}
  </span>
)
