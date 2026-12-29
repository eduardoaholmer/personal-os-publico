import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { type MonthView } from '../logic'
import { CASH, type Cash, partsOf } from './cash'
import { Dot } from './Coins'

/** O que entrou, num rolo de moedas cortado em quatro. No celular, os nomes em cima e um rolo só. */
export function Roll({
  view,
  money,
  phone,
  lit,
  onLit,
}: {
  view: MonthView
  money: MoneyFormat
  phone: boolean
  lit: Cash | null
  onLit: (cash: Cash | null) => void
}) {
  const parts = partsOf(view)
  const { phase, income, expected, free } = view
  if (!parts.length) return null
  const dim = (cash: Cash) => (lit && lit !== cash ? 'opacity-40' : undefined)
  const bar = 'rounded-[7px] roll'
  return (
    <div className={cn('flex flex-col gap-2', phase === 'now' ? 'mt-2.5' : 'mt-6')}>
      {phase === 'past' ? null : (
        <p className="m-0 text-[13px] leading-[1.45] text-fg-2">
          {expected > 0 ? 'Entram' : 'Entraram'} <Strong>{money.round(income)}</Strong>
          {free < 0 ? (
            <>
              , saem <Strong>{money.round(income - free)}</Strong>
            </>
          ) : expected > 0 && phase === 'now' ? (
            <>, {expected === income ? 'tudo' : <Strong>{money.round(expected)}</Strong>} ainda por vir</>
          ) : null}
        </p>
      )}
      <ul
        aria-label="Para onde foi o que entrou"
        className={cn('m-0 list-none p-0', phone ? 'grid grid-cols-2 gap-y-2' : 'flex gap-1')}
      >
        {parts.map(({ key, cash, name, cents, size }) => (
          <li
            key={key}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onLit(cash)}
            onPointerLeave={() => onLit(null)}
            className={cn(
              'flex min-w-0 transition-opacity duration-250',
              phone ? 'items-center' : 'min-w-max basis-0 flex-col justify-end gap-[7px]',
              dim(cash),
            )}
            style={phone ? undefined : { flexGrow: size }}
          >
            <span
              className={cn(
                'flex whitespace-nowrap text-fg-2',
                phone
                  ? 'items-center gap-[7px] text-[13px] max-[23.375rem]:gap-[5px] max-[23.375rem]:text-[12.5px]'
                  : 'flex-col pr-2.5 text-[13.5px] leading-[1.35]',
              )}
            >
              <span className="flex items-center gap-[7px]">
                <Dot cash={cash} />
                {name}
              </span>{' '}
              <b
                className={cn(
                  'font-display font-semibold text-fg-1 tabular',
                  phone ? 'text-[14px] max-[23.375rem]:text-[13px]' : 'text-[17px] tracking-[-0.02em]',
                )}
              >
                {money.round(cents)}
              </b>
            </span>
            {phone ? null : <span aria-hidden="true" className={cn('h-[26px]', bar, CASH[cash])} />}
          </li>
        ))}
      </ul>
      {phone ? (
        <span aria-hidden="true" className="flex gap-0.5">
          {parts.map(({ key, cash, size }) => (
            <span
              key={key}
              className={cn('h-[22px] min-w-[3px] basis-0', bar, CASH[cash])}
              style={{ flexGrow: size }}
            />
          ))}
        </span>
      ) : null}
    </div>
  )
}

const Strong = ({ children }: { children: string }) => (
  <strong className="font-semibold text-fg-1">{children}</strong>
)
