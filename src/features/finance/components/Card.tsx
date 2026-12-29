import { useState } from 'react'

import { Button, Chip, IconPlus, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { alive, freeLimit, invoice, nextMonths } from '../logic'
import { dayNumber, invoiceCloses, invoiceMonth, monthName, monthOf, monthShort } from '../months'
import { type Account, type FinanceData } from '../types'
import { CASH, GROOVE } from './cash'
import { brDay, invoiceText } from './labels'
import { PaneTop, TextButton } from './parts'

const HIGH = 150

/** Seis faturas em pé, da deste mês em diante: dá para ver as parcelas acabando. */
export function Card({
  data,
  cards,
  month,
  today,
  money,
  onEdit,
  onOpen,
  className,
}: {
  data: FinanceData
  cards: Account[]
  month: string
  today: string
  money: MoneyFormat
  onEdit: (id: string) => void
  onOpen: (id: string, month: string) => void
  className?: string
}) {
  const [chosen, setChosen] = useState<string | null>(null)
  const card = cards.find((c) => c.id === chosen) ?? cards[0]

  if (!card)
    return (
      <Pane as="section" aria-label="Cartão" className={className}>
        <PaneTop title="Cartão" />
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          Diga quando a fatura fecha e quando vence. O app põe cada compra no mês certo e mostra até quando
          vão as parcelas.
        </p>
        <Button variant="glass" size="sm" className="self-start" onClick={() => onEdit('novo')}>
          <IconPlus size={14} />
          Cadastrar cartão
        </Button>
      </Pane>
    )

  const list = nextMonths(month, 6).map((m) => invoice(data, card, m, today))
  const most = Math.max(1, ...list.map((i) => i.cents))
  const limit = freeLimit(data, card, today)
  const open = invoiceMonth(today, card)
  const closes = invoiceCloses(open, card)
  const last = alive(data.entries).reduce(
    (max, e) => (e.account_id === card.id && e.month > max ? e.month : max),
    open,
  )
  return (
    <Pane as="section" aria-label="Cartão" className={className}>
      <PaneTop
        title="Cartão"
        side={
          limit === null || !card.limit_cents
            ? null
            : `limite livre ${money.round(limit)} de ${money.round(card.limit_cents).replace(/^R\$\s/, '')}`
        }
      />
      {cards.length > 1 ? (
        <div role="group" aria-label="Escolher cartão" className="flex flex-wrap gap-2">
          {cards.map((c) => (
            <Chip key={c.id} pressed={c.id === card.id} onClick={() => setChosen(c.id)}>
              {c.name}
            </Chip>
          ))}
        </div>
      ) : null}
      <ul
        aria-label={`Faturas do ${card.name}`}
        className="-mx-2.5 my-0 grid list-none grid-cols-6 p-0 md:-mx-2"
      >
        {list.map((item) => {
          const text = invoiceText(item, today)
          const next = item.status === 'open' && item.cents > 0
          return (
            <li key={item.month}>
              <button
                type="button"
                disabled={!item.cents}
                onClick={() => onOpen(card.id, item.month)}
                className={cn(
                  'flex size-full flex-col items-center justify-end rounded-card border-0 bg-transparent px-0.5 py-2 leading-[1.35] text-fg-1 transition-colors duration-(--dur-hover) focus-visible:shadow-focus',
                  item.cents ? 'cursor-pointer hover:bg-hover' : 'cursor-default',
                )}
              >
                <span className="sr-only">{monthName(item.month)}: </span>
                <span
                  className={cn(
                    'font-display text-[12.5px] tracking-[-0.02em] whitespace-nowrap tabular md:text-[13.5px]',
                    item.cents ? 'font-semibold' : 'font-medium text-fg-3',
                    next ? 'mb-6' : 'mb-[9px]',
                  )}
                >
                  {item.cents ? money.round(item.cents) : 'nada'}
                </span>
                <span
                  aria-hidden="true"
                  className="relative mb-2 box-content block w-[34px] border-b-2 border-line-strong md:w-11"
                  style={{ height: Math.max(2, (item.cents / most) * HIGH) }}
                >
                  {item.cents ? (
                    <span
                      data-fall={`${card.id}_${item.month}`}
                      className={cn(
                        'coin-face relative block h-full rounded-[3px] coins',
                        CASH.card,
                        item.status === 'later' && 'opacity-45',
                      )}
                      style={{ ['--one' as string]: `${Math.max(4, (GROOVE / most) * HIGH)}px` }}
                    />
                  ) : null}
                  {next ? (
                    <span className="absolute inset-x-0.5 bottom-[calc(100%+6px)] h-[11px] rounded-t-[5px] border-[1.5px] border-b-0 border-dashed border-hang-tag-card" />
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-[13.5px] font-semibold">
                  {monthShort(item.month, item.month)}
                </span>{' '}
                <span
                  className={cn(
                    'min-h-[1.35em] text-[12px] whitespace-nowrap max-[23.375rem]:text-[11px] max-[23.375rem]:tracking-[-0.03em]',
                    text.startsWith('!') ? 'font-semibold text-danger-fg' : 'text-fg-2',
                  )}
                >
                  {text}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="m-0 text-[13px] leading-[1.45] text-fg-2">
        {last > open
          ? `As parcelas de hoje acabam em ${monthName(last)}.`
          : 'Sem parcelas para os próximos meses.'}{' '}
        A fatura de {monthName(open)} fecha{' '}
        {[open, monthOf(today)].includes(monthOf(closes))
          ? `dia ${dayNumber(closes)}`
          : `em ${brDay(closes)}`}
        .
      </p>
      <div className="-my-3 flex flex-wrap gap-x-5">
        <TextButton onClick={() => onEdit(card.id)}>Editar {card.name}</TextButton>
        <TextButton onClick={() => onEdit('novo')}>Outro cartão</TextButton>
      </div>
    </Pane>
  )
}
