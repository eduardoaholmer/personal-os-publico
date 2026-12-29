import { type KeyboardEvent, memo, type PointerEvent, useId, useRef, useState } from 'react'

import { cn } from '@/lib/cn'
import { useWidth } from '@/lib/useWidth'

import { dayLine } from '../day-line'
import { coinScale, type DayPlan } from '../days'
import { type MoneyFormat } from '../hooks'
import { type MonthView } from '../logic'
import { monthName } from '../months'
import { CASH, type Lit } from './cash'
import { Coins, MiniCoin } from './Coins'
import { Tags } from './Tags'

type Size = { height: number; pitch: number }
const WIDE: Size = { height: 176, pitch: 12 }
const PHONE: Size = { height: 116, pitch: 6 }

/** O mês dia a dia: uma pilha de moedas por dia, a de hoje em ouro e as que faltam em prata. */
export function Stage({
  view,
  plan,
  money,
  phone,
  todayKey,
  lit,
  leaving,
  onDue,
}: {
  view: MonthView
  plan: DayPlan
  money: MoneyFormat
  phone: boolean
  todayKey: string
  lit: Lit
  /** Quanto sai de hoje com o que está sendo escrito. */
  leaving: number
  onDue: (id: string) => void
}) {
  const { phase, month, free, income } = view
  const { days, today } = plan
  const [picked, setPicked] = useState<number | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const width = useWidth(area)
  const { height, pitch: base } = phone ? PHONE : WIDE
  const { worth, pitch } = coinScale(plan, height, base)
  const now = phase === 'now'
  const day = picked === null ? (now ? today : null) : Math.min(picked, days)

  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (!box.width) return
    const next = Math.floor(((event.clientX - box.left) / box.width) * days) + 1
    setPicked(Math.max(1, Math.min(days, next)))
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && picked !== null) {
      event.stopPropagation()
      setPicked(null)
      return
    }
    const from = day ?? 1
    const to = {
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      ArrowLeft: from - 1,
      ArrowDown: from - 1,
      PageUp: from + 7,
      PageDown: from - 7,
      Home: 1,
      End: days,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    // A primeira seta num mês sem dia escolhido começa do primeiro.
    setPicked(day === null && to > 0 && to <= 2 ? 1 : Math.max(1, Math.min(days, to)))
  }

  const [name, rest] = day === null ? ['', ''] : dayLine(view, plan, money, day)
  const upTo = now ? today : phase === 'past' ? days : 0
  /** Os dias que passam do topo. A escala só deixa dois. */
  const heavy = plan.totals.flatMap((cents, i) => ((cents / worth) * pitch > height ? [i + 1] : []))
  const y = (cents: number) => Math.max(1, height - (cents / worth) * pitch).toFixed(1)
  const line =
    upTo && income > 0
      ? `M0 ${y(plan.could[0] ?? 0)}${plan.could
          .slice(0, upTo)
          .map((c, i) => `V${y(c)}H${i + 1}`)
          .join('')}`
      : null

  return (
    <>
      <div
        className={cn(
          'relative max-md:mt-3.5 max-md:min-h-[74px] md:h-[74px]',
          // No celular, dois dias pesados perto um do outro pedem dois degraus para os valores.
          heavy.length > 1 ? 'max-md:pb-[38px]' : 'max-md:pb-[22px]',
        )}
      >
        {phone || free <= 0 || phase === 'past' ? null : <Funnel view={view} plan={plan} />}
        <p
          aria-hidden="true"
          className="m-0 text-[14px] leading-[1.45] text-fg-2 md:absolute md:top-2.5 md:left-0 md:line-clamp-2 md:w-[44%] md:max-w-[440px] md:max-xl:w-[52%]"
        >
          {day === null ? (
            'Escolha um dia para ver o que tem nele.'
          ) : (
            <>
              <b className="font-semibold text-fg-1">{name}</b>: {rest}
            </>
          )}
        </p>
      </div>
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label={`Dias de ${monthName(month)}`}
        aria-valuemin={1}
        aria-valuemax={days}
        aria-valuenow={day ?? 1}
        aria-valuetext={day === null ? 'Nenhum dia escolhido' : `${name}: ${rest}`}
        onKeyDown={onKeyDown}
        onPointerMove={at}
        onPointerDown={at}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && document.activeElement !== area.current) setPicked(null)
        }}
        onBlur={() => setPicked(null)}
        className="relative cursor-default touch-pan-y rounded-item focus-visible:shadow-focus"
        style={{ height: height + 8 }}
      >
        {day === null || (picked === null && now) ? null : (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 rounded-t-[10px] day-picked"
            style={{ left: `${((day - 1) / days) * 100}%`, width: `${100 / days}%` }}
          />
        )}
        <Piles {...{ view, plan, money, lit, leaving, worth, pitch, height, phone }} heavy={heavy.join()} />
        {line ? (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${days} ${height}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute bottom-0 left-0 z-2 w-full overflow-visible text-could"
            style={{ height }}
          >
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        ) : null}
      </div>
      <Axis {...{ view, plan, phone, todayKey }} each={width / days} />
      {phone ? null : <Tags {...{ view, money, todayKey, width, lit, onDue }} />}
      <Legend view={view} plan={plan} worth={worth} money={money} />
    </>
  )
}

/** Do livre, no rolo, até os dias que faltam: é ele que se reparte. */
function Funnel({ view, plan }: { view: MonthView; plan: DayPlan }) {
  const id = useId()
  const whole = Math.max(view.income, view.fixed + view.daily + view.card, 1)
  const top = (1 - view.free / whole) * 100
  const bottom = view.phase === 'now' ? ((plan.today - 1) / plan.days) * 100 : 0
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
    >
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--cash-free-ink)" stopOpacity=".2" />
        <stop offset="1" stopColor="var(--cash-free-ink)" stopOpacity=".015" />
      </linearGradient>
      <path fill={`url(#${id})`} d={`M${top} 0H100V100H${bottom}C${bottom} 55 ${top} 45 ${top} 0Z`} />
    </svg>
  )
}

const Piles = memo(function Piles({
  view,
  plan,
  money,
  lit,
  leaving,
  worth,
  pitch,
  height,
  phone,
  heavy,
}: {
  view: MonthView
  plan: DayPlan
  money: MoneyFormat
  lit: Lit
  leaving: number
  /** "8,9": os dias que passam do topo. Em texto, para a pilha não redesenhar à toa. */
  heavy: string
  worth: number
  pitch: number
  height: number
  phone: boolean
}) {
  const { phase } = view
  const { days, today, spent, totals, left, next, share, runsOut } = plan
  const coin = pitch - 1
  const most = Math.ceil(height / pitch) + 1
  const category = lit && typeof lit === 'object' ? lit.category : undefined
  // Uma categoria só de cartão não tem moeda aqui: apagar tudo não diria nada.
  const matches = category !== undefined && view.dailyEntries.some((e) => e.category_id === category)
  const dimSpent = (id: string | null) =>
    category !== undefined ? matches && id !== category : lit !== null && lit !== 'day'
  const dimFree = category !== undefined ? matches : lit !== null && lit !== 'free'
  const dim = (off: boolean) => (off ? 'opacity-20' : undefined)

  const [first = 0, second = 0] = heavy.split(',').map(Number)
  const close = second > 0 && second - first <= (phone ? 5 : 2)
  // Nada ainda: pilhas vazias mostram onde as moedas vão ficar.
  const blank = view.income === 0 && !view.dailyEntries.length && phase !== 'past'

  return (
    <div
      aria-hidden="true"
      className="relative z-1 grid h-full"
      style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}
    >
      {spent.map((entries, i) => {
        const day = i + 1
        const isToday = phase === 'now' && day === today
        const ahead = phase === 'future' || (phase === 'now' && day > today)
        const gone = Math.min(leaving, Math.max(0, left))
        const tall = day === first || day === second
        return (
          <div
            key={day}
            className={cn('relative flex items-end justify-center rounded-t-[10px]', isToday && 'day-now')}
          >
            <div
              className={cn(
                'relative flex w-[82%] flex-col-reverse gap-px md:w-[78%] md:max-w-7',
                tall && 'overflow-hidden pile-fade',
                isToday && 'pile-now',
              )}
              style={{ maxHeight: height }}
            >
              {entries.map((e) => (
                <Coins
                  key={e.id}
                  entry={e.id}
                  cents={e.amount_cents}
                  worth={worth}
                  height={coin}
                  most={most}
                  className={cn(
                    'coin transition-opacity duration-200 cash-day',
                    dim(dimSpent(e.category_id)),
                  )}
                />
              ))}
              {isToday ? (
                <>
                  <Coins
                    cents={left - gone}
                    worth={worth}
                    height={coin}
                    className={cn('coin transition-opacity duration-200 cash-now', dim(dimFree))}
                  />
                  <Coins cents={gone} worth={worth} height={coin} className="coin-leaving" />
                </>
              ) : null}
              {blank && day >= today
                ? [0, 1, 2, 3].map((n) => <span key={n} className="coin-hole" style={{ height: coin }} />)
                : null}
              {ahead ? (
                <Coins
                  cents={phase === 'future' ? share : next}
                  worth={worth}
                  height={coin}
                  className={cn(
                    'transition-opacity duration-200',
                    runsOut && day > runsOut ? 'coin-hole' : cn('coin', CASH.free),
                    dim(dimFree),
                  )}
                />
              ) : null}
            </div>
            {tall ? (
              <span
                className={cn(
                  'absolute text-[12px] font-semibold whitespace-nowrap text-fg-1 tabular',
                  // Lado a lado no computador, um valor cresce para cada lado.
                  close && !phone
                    ? day === first
                      ? 'right-0 pr-0.5'
                      : 'left-0 pl-0.5'
                    : day <= 2
                      ? 'left-0'
                      : day >= days - 1
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2',
                )}
                style={{ bottom: height + (close && phone && day === second ? 25 : 10) }}
              >
                {money.round(totals[i] ?? 0)}
              </span>
            ) : null}
          </div>
        )
      })}
    </div>
  )
})

/** Os dias embaixo. Aparecem os que cabem; no celular, um ponto marca onde ainda vence algo. */
function Axis({
  view,
  plan,
  phone,
  todayKey,
  each,
}: {
  view: MonthView
  plan: DayPlan
  phone: boolean
  todayKey: string
  /** A largura de um dia. */
  each: number
}) {
  const { days, today } = plan
  const fits = (day: number) => {
    if (today && Math.abs(day - today) * each < 24) return false
    if (phone || each < 14) return [1, 7, 14, 21, 28].includes(day)
    return each >= 23 || day % 2 === 1
  }
  return (
    <div
      aria-hidden="true"
      className="grid border-t border-line-strong pt-1.5 text-center text-[12px] text-fg-3 tabular max-md:mb-3 max-md:pb-3.5"
      style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: days }, (_, i) => {
        const day = i + 1
        const isToday = day === today
        const open = phone
          ? view.dues.find((d) => !d.paidBy.length && Number(d.day.slice(8)) === day)
          : undefined
        return (
          <span key={day} className="relative flex h-[18px] min-w-0 justify-center">
            {isToday ? (
              <span className="font-semibold text-lume">hoje</span>
            ) : fits(day) ? (
              <span>{day}</span>
            ) : null}
            {open ? (
              <span
                className={cn(
                  'absolute top-[22px] size-1.5 rounded-full',
                  open.day < todayKey ? 'bg-danger' : open.day === todayKey ? 'bg-lume' : 'bg-accent',
                )}
              />
            ) : null}
          </span>
        )
      })}
    </div>
  )
}

function Legend({
  view,
  plan,
  worth,
  money,
}: {
  view: MonthView
  plan: DayPlan
  worth: number
  money: MoneyFormat
}) {
  const { phase, income } = view
  const item = 'inline-flex items-center gap-[7px]'
  return (
    <p className="m-0 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] leading-[1.45] text-fg-3 md:gap-x-[18px]">
      <span className={item}>
        <MiniCoin cash="day" />
        gasto
      </span>
      {phase === 'now' && plan.left > 0 ? (
        <span className={item}>
          <MiniCoin cash="now" />
          de hoje
        </span>
      ) : null}
      {phase === 'past' ? null : (
        <span className={item}>
          <MiniCoin cash="free" />
          livre
        </span>
      )}
      {phase === 'future' || income <= 0 ? null : (
        <span className={item}>
          <span aria-hidden="true" className="w-[18px] border-t-2 border-could" />
          quanto dava por dia
        </span>
      )}
      {money.hidden || !(income || view.dailyEntries.length) ? null : (
        <span className="md:ml-auto">cada moeda vale {money.round(worth)}</span>
      )}
    </p>
  )
}
