import { Button, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { type CategorySpend, type MonthView } from '../logic'
import { monthName } from '../months'
import { CASH, GROOVE, type Lit } from './cash'
import { MiniCoin } from './Coins'
import { limitText } from './labels'
import { PaneTop, TextButton } from './parts'

const HIGH = 196

const topOf = ({ category, spent, status, forecast }: CategorySpend) =>
  Math.max(category?.limit_cents ?? 0, spent, status === 'near' ? forecast : 0)

/** Cada categoria é um tubo da altura do limite. O dia a dia entra embaixo e o cartão por cima. */
export function Spending({
  view,
  money,
  phone,
  aim,
  onLit,
  onOpen,
  onLimit,
  onCreate,
  className,
}: {
  view: MonthView
  money: MoneyFormat
  phone: boolean
  /** A categoria do que está sendo escrito. */
  aim: string | null
  onLit: (lit: Lit) => void
  onOpen: (id: string | null) => void
  onLimit: (id: string) => void
  onCreate: () => void
  className?: string
}) {
  const { categories, spent, month, phase } = view
  const shown = categories.filter((c) => c.spent > 0 || c.category?.limit_cents)
  const quiet = categories.flatMap((c) => (shown.includes(c) || !c.category ? [] : [c.category]))
  const most = Math.max(1, ...shown.map(topOf))
  const light = (id: string | null) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && onLit({ category: id }),
    onPointerLeave: () => onLit(null),
    onFocus: () => onLit({ category: id }),
    onBlur: () => onLit(null),
  })
  return (
    <Pane as="section" aria-label="Para onde foi" className={className}>
      <PaneTop title="Para onde foi" side={`${money.round(spent)} em ${monthName(month)}`}>
        <TextButton onClick={onCreate}>Nova categoria</TextButton>
      </PaneTop>
      {shown.length ? (
        <>
          <ul
            aria-label="Gastos por categoria"
            className={cn(
              'm-0 list-none p-0',
              phone
                ? '-mx-2 flex flex-col gap-0.5'
                : '-mx-2.5 grid grid-cols-[repeat(auto-fit,minmax(80px,1fr))]',
            )}
          >
            {shown.map((item) => {
              const id = item.category?.id ?? null
              return (
                <li key={id ?? 'sem'}>
                  <button
                    type="button"
                    onClick={() => onOpen(id)}
                    {...light(id)}
                    className={cn(
                      'w-full cursor-pointer border-0 bg-transparent text-fg-1 transition-colors duration-(--dur-hover) ease-glass hover:bg-hover focus-visible:shadow-focus',
                      phone
                        ? 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-[3px] rounded-card px-2 pt-[9px] pb-[11px] text-left'
                        : 'flex h-full flex-col items-center gap-px rounded-card px-0.5 pt-2.5 pb-2 text-center text-[13px] leading-[1.35]',
                      aim !== null && aim === id && 'bg-hover inset-ring inset-ring-lume-line',
                    )}
                  >
                    {phone ? null : <Tube item={item} most={most} />}
                    <span
                      className={cn(
                        'max-w-full font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]',
                        phone ? 'text-[14.5px]' : 'text-[13px]',
                      )}
                    >
                      {item.category?.name ?? 'Sem categoria'}
                    </span>{' '}
                    <span
                      className={cn(
                        'whitespace-nowrap text-fg-2 tabular',
                        phone ? 'text-[13px]' : 'text-[12.5px]',
                      )}
                    >
                      <b
                        className={cn(
                          'font-display font-semibold tracking-[-0.02em] text-fg-1',
                          phone ? 'text-[14.5px]' : 'block text-[14.5px]',
                        )}
                      >
                        {money.round(item.spent)}
                      </b>{' '}
                      {item.category?.limit_cents
                        ? `de ${money.round(item.category.limit_cents).replace(/^R\$\s/, '')}`
                        : id
                          ? 'sem limite'
                          : 'organizar'}
                    </span>{' '}
                    <State item={item} money={money} past={phase === 'past'} />
                    {phone ? <FlatTube item={item} most={most} /> : null}
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="m-0 flex flex-wrap gap-x-[18px] gap-y-1 text-[12.5px] text-fg-3">
            <span className="inline-flex items-center gap-[7px]">
              <MiniCoin cash="day" />
              dia a dia
            </span>
            <span className="inline-flex items-center gap-[7px]">
              <MiniCoin cash="card" />
              cartão
            </span>
            <span className="inline-flex items-center gap-[7px]">
              <span
                aria-hidden="true"
                className="h-2.5 w-3.5 rounded-[3px] border-[1.5px] border-t-[3px] border-tube-line border-t-tube-rim"
              />
              limite do mês
            </span>
          </p>
        </>
      ) : (
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {phase === 'past'
            ? 'Nenhum gasto por categoria neste mês.'
            : 'Cada categoria vira um tubo, e o dinheiro que saiu enche. Lance um gasto ou toque numa categoria para pôr um limite.'}
        </p>
      )}
      {quiet.length ? (
        <div role="group" aria-label="Pôr limite" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] text-fg-2">Pôr limite em</span>
          {quiet.map((c) => (
            <Button key={c.id} variant="outline" size="sm" onClick={() => onLimit(c.id)}>
              {c.name}
            </Button>
          ))}
        </div>
      ) : null}
    </Pane>
  )
}

/** O aviso aparece no tubo que passou. Com folga, fica só para o leitor de tela. */
function State({ item, money, past }: { item: CategorySpend; money: MoneyFormat; past: boolean }) {
  if (!item.category?.limit_cents) return null
  if (item.status === 'ok')
    return (
      <span className="sr-only">
        {past ? limitText(item, money).replace('Restam', 'Sobraram') : limitText(item, money)}
      </span>
    )
  return (
    <span
      className={cn(
        'font-semibold max-md:col-span-2 max-md:text-[13px] md:text-[12.5px]',
        item.status === 'over' ? 'text-danger-fg' : 'text-warning-fg',
      )}
    >
      {limitText(item, money)}
    </span>
  )
}

const pieces = ({ daily, card }: CategorySpend) =>
  [
    { cash: 'day', cents: Math.max(0, daily) },
    { cash: 'card', cents: Math.max(0, card) },
  ].filter((p) => p.cents > 0) as Array<{ cash: 'day' | 'card'; cents: number }>

function Tube({ item, most }: { item: CategorySpend; most: number }) {
  const px = (cents: number) => (Math.max(0, cents) / most) * HIGH
  const limit = item.category?.limit_cents ?? 0
  const over = item.status === 'over'
  return (
    <span aria-hidden="true" className="relative mb-[9px] block h-[214px] w-12">
      {limit ? (
        <span
          className={cn(
            'absolute -inset-x-[5px] -bottom-[5px] rounded-[6px_6px_12px_12px] border-[1.5px] border-t-0 tube',
            over ? 'border-late-line' : 'border-tube-line',
          )}
          style={{ height: px(limit) + 6 }}
        >
          <span
            className={cn(
              'absolute -inset-x-[5px] -top-0.5 h-1 rounded-full',
              over ? 'bg-danger' : 'bg-tube-rim',
            )}
          />
        </span>
      ) : null}
      <span className="absolute inset-x-0 bottom-0 flex flex-col-reverse" style={{ height: px(item.spent) }}>
        {pieces(item).map(({ cash, cents }) => (
          <span
            key={cash}
            data-fall={`${item.category?.id}_${cash}`}
            className={cn('coin-face relative block basis-0 rounded-[3px] coins', CASH[cash])}
            style={{ flexGrow: cents, ['--one' as string]: `${Math.max(4, px(GROOVE))}px` }}
          />
        ))}
      </span>
      {item.status === 'near' ? (
        <span
          className="absolute -inset-x-[5px] border-t-2 border-dashed border-warning-fg"
          style={{ bottom: px(item.forecast) }}
        />
      ) : null}
    </span>
  )
}

/** No celular o tubo deita: cabe um por linha, com o nome e o valor em cima. */
function FlatTube({ item, most }: { item: CategorySpend; most: number }) {
  const part = (cents: number) => `${(Math.max(0, cents) / most) * 100}%`
  const limit = item.category?.limit_cents ?? 0
  const over = item.status === 'over'
  return (
    <span aria-hidden="true" className="relative col-span-2 mt-[5px] mr-[5px] mb-0.5 block h-5">
      {limit ? (
        <span
          className={cn(
            'absolute -inset-y-[3px] left-0 rounded-[7px_3px_3px_7px] border-[1.5px] border-r-0 bg-fill',
            over ? 'border-late-line' : 'border-tube-line',
          )}
          style={{ width: part(limit) }}
        >
          <span
            className={cn(
              'absolute -inset-y-1 -right-[3px] w-1 rounded-full',
              over ? 'bg-danger' : 'bg-tube-rim',
            )}
          />
        </span>
      ) : null}
      <span className="absolute inset-y-0 left-0.5 flex" style={{ width: part(item.spent) }}>
        {pieces(item).map(({ cash, cents }) => (
          <span
            key={cash}
            data-fall={`${item.category?.id}_${cash}`}
            className={cn('roll block basis-0 rounded-[3px]', CASH[cash])}
            style={{ flexGrow: cents }}
          />
        ))}
      </span>
      {item.status === 'near' ? (
        <span
          className="absolute -inset-y-[5px] border-l-2 border-dashed border-warning-fg"
          style={{ left: `min(${part(item.forecast)}, calc(100% - 2px))` }}
        />
      ) : null}
    </span>
  )
}
