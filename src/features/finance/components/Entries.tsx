import { useMemo, useState } from 'react'

import { Button, IconDownload, Pane } from '@/components/ui'

import { type MoneyFormat } from '../hooks'
import { monthName, monthOf } from '../months'
import { entriesByDay } from '../by-day'
import { type FinanceData } from '../types'
import { DayTop, EntryRow } from './EntryList'
import { count } from './labels'
import { PaneTop, TextButton } from './parts'

/** Os lançamentos do mês, um dia por coluna. */
export function Entries({
  data,
  month,
  today,
  money,
  phone,
  canImport,
  onOpen,
  onImport,
  className,
}: {
  data: FinanceData
  month: string
  today: string
  money: MoneyFormat
  phone: boolean
  canImport: boolean
  onOpen: (id: string) => void
  onImport: () => void
  className?: string
}) {
  const [all, setAll] = useState(false)
  const days = useMemo(() => entriesByDay(data, month), [data, month])
  const first = phone ? 3 : 4
  const shown = all ? days : days.slice(0, first)
  const total = days.reduce((n, d) => n + d.items.length, 0)
  const more = days.length - first
  return (
    <Pane as="section" aria-label="Lançamentos" className={className}>
      <PaneTop
        title="Lançamentos"
        side={
          total && !phone ? `${count(total, 'lançamento', 'lançamentos')} em ${monthName(month)}` : undefined
        }
      >
        {canImport ? (
          <Button variant="glass" size="sm" onClick={onImport}>
            <IconDownload size={16} />
            Importar extrato
          </Button>
        ) : null}
      </PaneTop>
      {days.length ? (
        <div className="grid grid-cols-1 gap-x-7 gap-y-[18px] md:grid-cols-[repeat(auto-fill,minmax(228px,1fr))]">
          {shown.map(({ day, items }) => {
            const out = items.reduce((n, { entry }) => n + (entry.kind === 'out' ? entry.amount_cents : 0), 0)
            return (
              <div key={day}>
                <DayTop {...{ day, today, month }} total={out ? money.round(out) : null} />
                <ul className="-mx-2 mt-1 mb-0 list-none p-0">
                  {items.map(({ entry, times }) => (
                    <li key={entry.id}>
                      <EntryRow {...{ entry, times, data, money, onOpen }} />
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {month === monthOf(today)
            ? 'Nenhum lançamento ainda. Escreva o primeiro no campo lá em cima.'
            : `Nada lançado em ${monthName(month)}.`}
        </p>
      )}
      {more > 0 ? (
        <TextButton aria-expanded={all} className="-my-1.5 self-start" onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : more === 1 ? 'Ver o outro dia' : `Ver os outros ${more} dias`}
        </TextButton>
      ) : null}
    </Pane>
  )
}
