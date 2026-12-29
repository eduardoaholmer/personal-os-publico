import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { type Entry, type FinanceData } from '../types'
import { MiniCoin } from './Coins'
import { capital, dayText, entryInfo } from './labels'
import { TAP } from './parts'

/** Um lançamento: a cor da moeda diz de onde saiu, e está escrito embaixo. */
export function EntryRow({
  entry,
  data,
  money,
  times,
  onOpen,
}: {
  entry: Entry
  data: FinanceData
  money: MoneyFormat
  /** Parcelas de uma compra mostrada inteira. */
  times?: number
  onOpen: (id: string) => void
}) {
  const { text, cash } = entryInfo(entry, data, times)
  const quiet = entry.kind === 'payment' || entry.kind === 'transfer'
  return (
    <button
      type="button"
      onClick={() => onOpen(entry.id)}
      className={cn('flex min-h-[52px] w-full items-center gap-3 rounded-control px-2 py-1 text-[14px]', TAP)}
    >
      <MiniCoin cash={cash} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] leading-[1.3] font-semibold [overflow-wrap:anywhere]">
          {entry.description}
        </span>{' '}
        <span className="block text-[13px] text-fg-2">{text}</span>
      </span>{' '}
      <span
        className={cn(
          'font-display font-medium whitespace-nowrap tabular',
          entry.kind === 'in' ? 'text-success' : quiet && 'text-fg-2',
        )}
      >
        {entry.kind === 'in' ? '+ ' : ''}
        {money.full(entry.amount_cents)}
      </span>
    </button>
  )
}

/** O dia e o que saiu nele. */
export const DayTop = ({
  day,
  today,
  month,
  total,
}: {
  day: string
  today: string
  /** O mês que a tela mostra: dia de outro mês diz qual é. */
  month: string
  total: string | null
}) => (
  <h3 className="m-0 flex justify-between border-b border-divider pb-1.5 text-[13.5px] font-semibold">
    {capital(dayText(day, today, month))}{' '}
    {total ? <span className="font-medium text-fg-2 tabular">{total}</span> : null}
  </h3>
)

/** Lançamentos por dia, do mais novo para o mais velho. */
export function EntryList({
  entries,
  data,
  today,
  month,
  money,
  onOpen,
  extra,
}: {
  entries: Entry[]
  data: FinanceData
  today: string
  month: string
  money: MoneyFormat
  onOpen: (id: string) => void
  /** Conteúdo sob a linha, como a escolha da categoria. */
  extra?: (entry: Entry) => ReactNode
}) {
  const days = [...new Set(entries.map((e) => e.day))]
  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => (
        <div key={day}>
          <DayTop {...{ day, today, month }} total={null} />
          <ul className="-mx-2 mt-1 mb-0 list-none p-0">
            {entries
              .filter((e) => e.day === day)
              .map((entry) => (
                <li key={entry.id}>
                  <EntryRow {...{ entry, data, money, onOpen }} />
                  {extra?.(entry)}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
