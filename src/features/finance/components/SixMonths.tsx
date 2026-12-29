import { useMemo } from 'react'

import { Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { monthView } from '../logic'
import { addMonths, monthName, monthOf, monthsBetween, monthShort } from '../months'
import { type FinanceData } from '../types'
import { CASH, partsOf } from './cash'
import { PaneTop } from './parts'

/** Os seis meses que mostram o escolhido, sem os vazios do começo. */
function windowOf(month: string, current: string) {
  const end = month > current ? month : monthsBetween(month, current) > 5 ? addMonths(month, 5) : current
  return Array.from({ length: 6 }, (_, i) => addMonths(end, i - 5))
}

/** O que entrou e para onde foi, mês a mês, na mesma medida. */
export function SixMonths({
  data,
  month,
  today,
  money,
  onMonth,
  className,
}: {
  data: FinanceData
  month: string
  today: string
  money: MoneyFormat
  onMonth: (month: string) => void
  className?: string
}) {
  const current = monthOf(today)
  const list = useMemo(() => {
    const views = windowOf(month, current).map((m) => monthView(data, m, today))
    const first = views.findIndex((v) => v.income || v.fixed || v.daily || v.card || v.month >= current)
    return views.slice(Math.max(0, first))
  }, [data, month, current, today])
  const out = (v: (typeof list)[number]) => v.fixed + v.daily + v.card
  const most = Math.max(1, ...list.map((v) => Math.max(v.income, out(v))))

  return (
    <Pane as="section" aria-label="Seis meses" className={className}>
      <PaneTop title="Seis meses" side="o que entrou e para onde foi" />
      <ul className="-mx-2.5 my-0 flex flex-1 list-none flex-col justify-around p-0">
        {list.map((view) => {
          const { free, income } = view
          const short = free < 0
          const isNow = view.month === current
          const size = Math.max(income, out(view))
          return (
            <li key={view.month}>
              <button
                type="button"
                aria-current={view.month === month ? 'true' : undefined}
                onClick={() => onMonth(view.month)}
                className={cn(
                  'grid min-h-[54px] w-full cursor-pointer grid-cols-[34px_minmax(0,1fr)_84px] items-center gap-2.5 rounded-control border-0 bg-transparent px-2.5 py-1 text-left text-fg-1 transition-colors duration-(--dur-hover) hover:bg-hover focus-visible:shadow-focus md:min-h-[46px] md:grid-cols-[42px_minmax(0,1fr)_116px] md:gap-3.5',
                  view.month === month &&
                    (isNow
                      ? 'bg-lume/6 inset-ring inset-ring-lume/25'
                      : 'bg-fill-active inset-ring inset-ring-line-strong'),
                )}
              >
                <span className={cn('text-[13.5px] font-semibold', isNow && 'text-lume')}>
                  <span aria-hidden="true">{monthShort(view.month, view.month)}</span>
                  <span className="sr-only">
                    {monthName(view.month)}
                    {view.month.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${view.month.slice(0, 4)}`}
                  </span>
                </span>{' '}
                <span aria-hidden="true" className="block">
                  <span
                    className="relative flex min-w-[3px] gap-[3px]"
                    style={{ width: `${(size / most) * 100}%` }}
                  >
                    {partsOf(view).map(({ key, cash, size: part }) => (
                      <span
                        key={key}
                        className={cn('roll h-[18px] min-w-[3px] basis-0 rounded-[5px]', CASH[cash])}
                        style={{ flexGrow: part }}
                      />
                    ))}
                    {short ? (
                      <span
                        className="absolute -inset-y-1.5 border-l-2 border-danger-fg"
                        style={{ left: `${(income / size) * 100}%` }}
                      />
                    ) : null}
                  </span>
                </span>{' '}
                <span
                  className={cn(
                    'text-right text-[14.5px] whitespace-nowrap max-md:flex max-md:flex-col max-md:leading-tight',
                    short && 'text-danger-fg',
                  )}
                >
                  <b className="font-display font-semibold tabular">{money.round(Math.abs(free))}</b>{' '}
                  <span className={cn('text-[12.5px] font-medium', !short && 'text-fg-2')}>
                    {short
                      ? view.phase === 'past'
                        ? '! faltou'
                        : '! falta'
                      : view.phase === 'past'
                        ? 'sobrou'
                        : 'livre'}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {list.length < 2 ? (
        <p className="m-0 text-[13px] text-fg-2">Cada mês que fechar entra aqui, para comparar.</p>
      ) : null}
    </Pane>
  )
}
