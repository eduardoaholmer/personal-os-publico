import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useEffect, useRef, useState } from 'react'

import { Button, IconChevronDown, IconChevronLeft, IconChevronRight, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, daysBetween, weekdayOf } from '@/lib/dates'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { HISTORY_DAYS } from '../api'
import { countDish } from '../count'
import { type FoodActions, type ReadyFood, type WeekView } from '../hooks'
import { clock as hour, count, dayNumber, mealOn, WEEKDAY_SHORT, weekTitle, whole } from '../labels'
import { activeMeals, average, type DayCount, dayCount, isOpen, type Slot, weekTally } from '../logic'
import { keyIn } from '../plate'
import { dishPlate, plateOf, readiness, slotState } from '../readiness'
import { type Choice, copyLastWeek, suggestWeek } from '../suggest'
import { capital } from '../words'
import { type FoodDrag, slotKey } from './drag'
import { IconSwap } from './meal-icons'
import { Meter, TAP, TextButton } from './parts'
import { PlateSlot } from './Plate'

/** Uma sugestão à espera de um sim. */
type Offer = { choice: Choice; more: boolean }

type Props = {
  food: ReadyFood
  actions: FoodActions
  view: WeekView
  current: string
  phone: boolean
  /** As vazias mostram uma sugestão cada. */
  filling: boolean
  onFill: (on: boolean) => void
  onWeek: (start: string) => void
  onOpen: (slot: Slot) => void
  onNew: () => void
  /** O ingrediente sob o cursor nas compras, e o que acabou de chegar. */
  lit: string | null
  fresh: string | null
}

/** A semana: uma bandeja por dia, com a conta do dia na ponta. */
export function Week({
  food,
  actions,
  view,
  current,
  phone,
  filling,
  onFill,
  onWeek,
  onOpen,
  onNew,
  lit,
  fresh,
}: Props) {
  const { data, clock, weekStart, pantry, book, dayOf, goal, showCounts } = food
  const { start, days, slots } = view
  // Muitas refeições não cabem lado a lado num tablet: a semana vira a lista do celular.
  const roomy = useMediaQuery('(min-width: 77.5rem)')
  const list = phone || (activeMeals(data.meals).length > 5 && !roomy)
  const suggest = () => suggestWeek({ data, slots, clock, weekStart, pantry, book })
  // As sugestões não mudam enquanto a pessoa aceita uma por uma.
  const [offered, setOffered] = useState(() => (filling ? suggest() : []))
  const now = `${start} ${filling}`
  const [was, setWas] = useState(now)
  const [turn, setTurn] = useState<Record<string, number>>({})
  const [day, setDay] = useState<string | null | undefined>(undefined)
  const before = useRef(false)
  // Outra semana recomeça sem remontar: o foco fica na seta que a pessoa apertou.
  if (was !== now) {
    setWas(now)
    setOffered(filling ? suggest() : [])
    setTurn({})
    setDay(undefined)
  }

  const offers = new Map<string, Offer & { slot: Slot }>()
  for (const { slot, choices } of offered) {
    const key = slotKey(slot)
    const target = slots.find((s) => slotKey(s) === key)
    const choice = choices[(turn[key] ?? 0) % choices.length]
    if (target && choice && isOpen(target, clock))
      offers.set(key, { slot: target, choice, more: choices.length > 1 })
  }
  const on = offers.size > 0
  const possible = filling ? [] : suggest()
  const copies = on ? copyLastWeek(data, slots, clock) : []

  useEffect(() => {
    if (filling) document.getElementById('semana')?.scrollIntoView({ block: 'start' })
    if (filling || before.current)
      (document.getElementById('preencher') ?? document.getElementById('semana-titulo'))?.focus({
        preventScroll: true,
      })
    before.current = filling
  }, [filling])

  const planOf = ({ dish }: Choice) => ({ place: 'home' as const, name: dish.name, dish })
  function accept(offer: Offer & { slot: Slot }) {
    actions.fill(
      [{ slot: offer.slot, what: planOf(offer.choice) }],
      offer.choice.dish.name,
      mealOn(offer.slot, clock.today),
    )
    if (offers.size === 1) onFill(false)
  }
  function acceptAll() {
    actions.fill(
      [...offers.values()].map(({ slot, choice }) => ({ slot, what: planOf(choice) })),
      `${count(offers.size, 'refeição', 'refeições')} no plano`,
    )
    onFill(false)
  }
  function copy() {
    actions.fill(
      copies.map(({ slot, from }) => ({
        slot,
        what: {
          place: 'home',
          name: from.name,
          dish: data.dishes.find((d) => d.id === from.dish_id) ?? null,
          items: from.items,
          portions: from.portions,
        },
      })),
      `${count(copies.length, 'refeição', 'refeições')} como na semana passada`,
    )
    onFill(false)
  }

  const counts = days.map((d) => dayCount(data, d, clock, book, dayOf))
  const most = goal.kcal
    ? goal.kcal * 1.15
    : Math.max(1, ...counts.map((c) => (c.eaten[0] + c.ahead[0]) * 1.05))
  const meals = activeMeals(data.meals)
  const n = meals.length
  const tomorrow = addDays(clock.today, 1)
  const openDay =
    day === undefined
      ? on
        ? [...offers.values()][0]?.slot.day
        : days.includes(tomorrow)
          ? tomorrow
          : null
      : day
  const { days: title, month } = weekTitle(start)
  const tally = weekTally(slots)
  const mean = average(counts)
  const past = start < current

  const rowOf = (dayCounted: DayCount) => {
    const own = slots.filter((s) => s.day === dayCounted.day)
    const extra = own.reduce((sum, slot) => {
      const offer = offers.get(slotKey(slot))
      return sum + (offer ? (countDish(offer.choice.dish, book)?.nums[0] ?? 0) : 0)
    }, 0)
    return { own, extra }
  }
  const cell = (slot: Slot, compact: boolean) => (
    <Cell
      key={slot.meal.id}
      {...{ food, slot, compact, lit, fresh }}
      draggable={!list}
      tall={n > 4}
      offer={offers.get(slotKey(slot))}
      onOpen={() => onOpen(slot)}
      onAccept={() => {
        const offer = offers.get(slotKey(slot))
        if (offer) accept(offer)
      }}
      onNext={() => setTurn({ ...turn, [slotKey(slot)]: (turn[slotKey(slot)] ?? 0) + 1 })}
    />
  )
  const columns = {
    '--n': n,
  } as React.CSSProperties
  const grid =
    'grid grid-cols-[70px_repeat(var(--n),minmax(0,1fr))_104px] gap-1.5 min-[77.5rem]:grid-cols-[78px_repeat(var(--n),minmax(0,1fr))_132px] min-[83.1875rem]:grid-cols-[84px_repeat(var(--n),minmax(0,1fr))_160px]'

  return (
    <Pane
      id="semana"
      aria-label="A semana"
      style={columns}
      className="scroll-mt-24 gap-2! px-4! md:px-[22px]!"
    >
      <div className="mb-1 flex min-h-[46px] flex-wrap items-center gap-x-3 gap-y-2.5">
        <h2
          id="semana-titulo"
          tabIndex={-1}
          className="m-0 rounded-item font-display text-[17px] font-semibold tracking-[-0.02em] outline-none focus-visible:shadow-focus"
        >
          A semana
        </h2>
        {on ? (
          <p className="m-0 text-[13.5px] text-fg-2 max-md:basis-full">
            Toque para pôr no plano. A seta troca a sugestão.
          </p>
        ) : filling ? (
          <p className="m-0 text-[13.5px] text-fg-2 max-md:basis-full">
            {slots.some((s) => isOpen(s, clock))
              ? 'Falta um prato para o app ter o que sugerir.'
              : 'Não há nada vazio para preencher aqui.'}
          </p>
        ) : (
          <p aria-live="polite" className="m-0 text-[13.5px] text-fg-3">
            {title} de {month}
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2.5 max-md:ml-0 max-md:w-full">
          {on ? (
            <>
              {copies.length ? (
                <Button variant="text" className="max-md:order-last max-md:basis-full" onClick={copy}>
                  Copiar a semana passada
                </Button>
              ) : null}
              <Button variant="glass" onClick={() => onFill(false)}>
                Agora não
              </Button>
              <Button id="preencher" className="max-md:flex-1" onClick={acceptAll}>
                {offers.size === 1 ? 'Pôr no plano' : `Pôr as ${offers.size} no plano`}
              </Button>
            </>
          ) : (
            <>
              {filling && !data.dishes.some((d) => !d.deleted_at) ? (
                <Button id="preencher" variant="glass" onClick={onNew}>
                  Criar um prato
                </Button>
              ) : null}
              {start === current ? null : (
                <Button variant="text" onClick={() => onWeek(current)}>
                  Esta semana
                </Button>
              )}
              <Button
                variant="icon"
                aria-label="Semana anterior"
                disabled={daysBetween(start, clock.today) >= HISTORY_DAYS - 14}
                onClick={() => onWeek(addDays(start, -7))}
              >
                <IconChevronLeft />
              </Button>
              <Button variant="icon" aria-label="Próxima semana" onClick={() => onWeek(addDays(start, 7))}>
                <IconChevronRight />
              </Button>
              {possible.length ? (
                <Button id="preencher" variant="glass" className="max-md:flex-1" onClick={() => onFill(true)}>
                  Preencher {possible.length === 1 ? 'a que falta' : `as ${possible.length} vazias`}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {list ? null : (
        <div aria-hidden="true" className={cn(grid, 'px-1 text-[13px] text-fg-3 min-[77.5rem]:px-3')}>
          <span />
          {meals.map((meal) => (
            <span key={meal.id} className="truncate max-[77.5rem]:text-center min-[77.5rem]:pl-2">
              {meal.name}{' '}
              <span className={cn('ml-1 tabular opacity-75 max-[77.5rem]:hidden', n > 4 && 'hidden')}>
                {hour(meal.at_time)}
              </span>
            </span>
          ))}
          <span className="min-[77.5rem]:pl-2">
            O dia
            {showCounts && goal.kcal ? (
              <span className="max-[77.5rem]:hidden">, de {whole(goal.kcal)}</span>
            ) : null}
          </span>
        </div>
      )}
      <ol className="-mx-2 my-0 flex list-none flex-col gap-0.5 p-0 md:-mx-2.5 md:gap-1">
        {counts.map((dayCounted) => {
          const { own, extra } = rowOf(dayCounted)
          const today = dayCounted.day === clock.today
          const opened = list && openDay === dayCounted.day
          const name = <DayName {...{ food, actions, own }} opened={!list || opened} />
          const total = (
            <DayTotal {...{ food, own, extra, most, list }} counted={dayCounted} short={list && !opened} />
          )
          const row = cn(
            'rounded-[18px] md:rounded-[20px]',
            today
              ? 'bg-now-row inset-ring inset-ring-now-row-line'
              : opened && 'bg-fill inset-ring inset-ring-line',
          )
          if (!list)
            return (
              <li
                key={dayCounted.day}
                aria-current={today ? 'date' : undefined}
                className={cn(row, grid, 'px-3.5 py-[5px] min-[77.5rem]:px-[22px]')}
              >
                {name}
                {own.map((slot) => cell(slot, false))}
                {total}
              </li>
            )
          // Com a mesma chave nos dois desenhos da linha, o foco continua no botão ao abrir e fechar.
          const toggle = (
            <button
              key="nomes"
              type="button"
              aria-expanded={opened}
              aria-label={`Nomes dos pratos de ${dayTitle(dayCounted.day, clock.today)}`}
              onClick={() => setDay(opened ? null : dayCounted.day)}
              className={cn(
                TAP,
                'grid size-11 place-items-center rounded-item p-0 text-fg-3 max-[23.375rem]:w-10',
              )}
            >
              <IconChevronDown size={16} className={cn('transition-transform', opened && 'rotate-180')} />
            </button>
          )
          if (opened)
            return (
              <li
                key={dayCounted.day}
                aria-current={today ? 'date' : undefined}
                className={cn(row, 'flex flex-col gap-0.5 pt-1 pr-2.5 pb-2 pl-3')}
              >
                <div className="-mr-2.5 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center">
                  {name}
                  {total}
                  {toggle}
                </div>
                {own.map((slot) => cell(slot, false))}
              </li>
            )
          return (
            <li key={dayCounted.day} aria-current={today ? 'date' : undefined} className={row}>
              <div
                className={cn(
                  'grid grid-cols-[46px_minmax(0,1fr)_54px_44px] items-center py-0.5 pl-2.5 max-[23.375rem]:grid-cols-[40px_minmax(0,1fr)_40px_40px] max-[21.5625rem]:grid-cols-[36px_minmax(0,1fr)_40px] md:grid-cols-[60px_minmax(0,1fr)_84px_44px]',
                )}
              >
                {name}
                <div
                  className={cn(
                    'grid',
                    n > 5
                      ? 'grid-cols-4 md:grid-cols-[repeat(var(--n),minmax(0,1fr))]'
                      : 'grid-cols-[repeat(var(--n),minmax(0,1fr))]',
                  )}
                >
                  {own.map((slot) => cell(slot, true))}
                </div>
                {total}
                {toggle}
              </div>
            </li>
          )
        })}
      </ol>
      <p className="m-0 flex flex-wrap gap-x-[22px] gap-y-1 px-0.5 pt-3 text-[13.5px] text-fg-2">
        <span>
          <Strong>
            {tally.written} de {tally.total}
          </Strong>{' '}
          {past ? 'com registro' : 'com plano'}
        </span>
        {tally.home || tally.out ? (
          <span>
            <Strong>{tally.home}</Strong> em casa, <Strong>{tally.out}</Strong> fora
          </span>
        ) : null}
        {showCounts && mean.days ? (
          <span>
            média de <Strong>{whole(mean.kcal)}</Strong> kcal{' '}
            {mean.days === 1 ? 'no dia completo' : `nos ${mean.days} dias completos`}
          </span>
        ) : null}
        {showCounts ? <span className="text-fg-3">Calorias pela TACO e pelo IBGE</span> : null}
      </p>
    </Pane>
  )
}

const Strong = ({ children }: { children: React.ReactNode }) => (
  <strong className="font-semibold text-fg-1 tabular">{children}</strong>
)

const dayTitle = (day: string, today: string) =>
  day === today ? 'hoje' : `${(WEEKDAY_SHORT[weekdayOf(day)] ?? '').toLowerCase()} ${dayNumber(day)}`

/** O dia, e o que ele pede: comprar o que falta ou marcar o que ficou para trás. */
function DayName({
  food,
  actions,
  own,
  opened,
}: {
  food: ReadyFood
  actions: FoodActions
  own: Slot[]
  /** Fechado no celular, só cabem o dia e o número. */
  opened: boolean
}) {
  const { clock, book } = food
  const day = own[0]?.day ?? clock.today
  const today = day === clock.today
  const late = own.filter((s) => s.status === 'late')
  const lacking = new Set(
    own.flatMap((slot) => readiness(food, slot).lacking.map((name) => keyIn({ name, food: null }, book))),
  ).size
  return (
    <div
      className={cn(
        'flex flex-wrap items-baseline self-center text-fg-2',
        opened ? 'gap-x-1.5 text-[15px] md:text-[14px]' : 'flex-col text-[13px] leading-tight',
      )}
    >
      <span className={cn('font-semibold', today ? 'text-lume' : 'text-fg-1')}>
        {today ? 'hoje' : (WEEKDAY_SHORT[weekdayOf(day)] ?? '').toLowerCase()}
      </span>{' '}
      <span className="font-display tabular">{dayNumber(day)}</span>
      {!opened ? null : late.length ? (
        <TextButton
          className="text-[13px]! font-medium! md:basis-full md:text-left"
          onClick={() => actions.eatAll(late)}
        >
          Comi tudo
          <span className="sr-only"> de {dayTitle(day, clock.today)}</span>
        </TextButton>
      ) : lacking ? (
        <span className="text-[12.5px] whitespace-nowrap text-warning-fg md:basis-full">
          <span className="font-medium">! {count(lacking, 'item', 'itens')}</span>
        </span>
      ) : null}
    </div>
  )
}

/** Quanto o dia soma, contra a meta. Sem as calorias, quantas refeições têm plano. */
function DayTotal({
  food,
  own,
  counted,
  extra,
  most,
  list,
  short,
}: {
  food: ReadyFood
  own: Slot[]
  counted: DayCount
  /** O que as sugestões do dia somariam. */
  extra: number
  most: number
  /** As linhas do celular, em vez da grade. */
  list: boolean
  /** Só o número: a linha fechada do celular. */
  short: boolean
}) {
  const { clock, goal, showCounts } = food
  const today = counted.day === clock.today
  const eaten = counted.eaten[0]
  const plan = eaten + counted.ahead[0]
  const late = own.filter((s) => s.status === 'late').length
  const note = extra
    ? 'se aceitar'
    : counted.uncounted
      ? `+ ${counted.uncounted} sem conta`
      : late
        ? `+ ${late} sem marcar`
        : 'kcal'
  const planned = own.filter((s) => s.entry).length
  return (
    <div
      className={cn(
        'min-w-0 self-center text-[12.5px] text-fg-3',
        list ? 'text-right' : 'min-[77.5rem]:pl-2',
        short && 'max-[21.5625rem]:hidden',
      )}
    >
      <p
        className={cn(
          'm-0 flex items-baseline gap-x-1.5 whitespace-nowrap max-[83.1875rem]:flex-wrap',
          list && 'justify-end max-[83.1875rem]:flex-nowrap',
        )}
      >
        <span
          className={cn(
            'font-display font-semibold tabular',
            short ? 'text-[14px] max-[23.375rem]:text-[12.5px]' : 'text-[17px]',
            today ? 'text-lume' : 'text-fg-1',
          )}
        >
          {showCounts ? whole(plan + extra) : `${planned}/${own.length}`}
        </span>{' '}
        <span className={cn(short && 'sr-only')}>
          {showCounts ? note : counted.day < clock.today ? 'com registro' : 'com plano'}
        </span>
      </p>
      {showCounts ? (
        <Meter
          className={cn(short ? 'mt-1 h-1!' : 'mt-[7px]')}
          done={eaten}
          plan={plan}
          offer={plan + extra}
          goal={goal.kcal}
          full={most}
        />
      ) : null}
    </div>
  )
}

function Cell({
  food,
  slot,
  offer,
  compact,
  tall,
  draggable,
  lit,
  fresh,
  onOpen,
  onAccept,
  onNext,
}: {
  food: ReadyFood
  slot: Slot
  offer: Offer | undefined
  /** Só o prato, com o sinal do que pede atenção. */
  compact: boolean
  /** Muitas refeições: o nome vai embaixo do prato. */
  tall: boolean
  draggable: boolean
  lit: string | null
  fresh: string | null
  onOpen: () => void
  onAccept: () => void
  onNext: () => void
}) {
  const { clock } = food
  const { entry, status, name } = slot
  const { setNodeRef: dropRef, isOver } = useDroppable({
    id: slotKey(slot),
    data: { slot },
    disabled: !draggable || status === 'done' || slot.day < clock.today,
  })
  const {
    setNodeRef: dragRef,
    listeners,
    isDragging,
  } = useDraggable({
    id: `slot:${slotKey(slot)}`,
    data: { slot, name } satisfies FoodDrag,
    disabled: !draggable || !entry || status === 'done' || slot.day < clock.today,
  })
  const when = capital(mealOn(slot, clock.today))
  const state = slotState(food, slot)
  const look = offer ? dishPlate(food, offer.choice.dish) : plateOf(food, slot)
  const uses = Boolean(lit && status !== 'done' && look.slices.some((s) => s.key === lit))
  // No celular a linha aberta é uma lista; no computador, com pouco espaço, o prato fica em cima.
  const stacked = !compact && draggable
  // A sugestão ainda divide o espaço com a seta: fica em pé por mais tempo.
  const narrow = stacked && Boolean(offer)
  const text = (
    <span
      className={cn(
        'min-w-0 text-[13.5px] leading-[1.35]',
        compact ? 'sr-only' : 'flex-1',
        stacked && 'max-[77.5rem]:w-full max-[77.5rem]:flex-none',
        narrow && 'max-[83.1875rem]:w-full max-[83.1875rem]:flex-none',
        stacked && tall && 'min-[77.5rem]:w-full min-[77.5rem]:flex-none',
      )}
    >
      <span className="sr-only">{offer ? `${when}, sugestão:` : `${when}:`}</span>{' '}
      {offer || name ? (
        <span className="block leading-[1.3] font-semibold break-words">
          {offer?.choice.dish.name ?? name}
        </span>
      ) : null}{' '}
      <span
        className={cn(
          'block text-[13px] tabular',
          offer ? 'text-fg-2' : state.tone,
          state.mark && 'font-medium',
        )}
      >
        {offer ? offer.choice.why : state.text}
      </span>
    </span>
  )
  return (
    <div
      ref={dropRef}
      className={cn(
        'relative flex min-w-0 items-center rounded-[16px]',
        stacked && 'max-[77.5rem]:flex-col',
        narrow && 'max-[83.1875rem]:flex-col',
        stacked && tall && 'min-[77.5rem]:flex-col',
        offer && !compact && 'bg-offer-cell inset-ring inset-ring-offer-cell-line max-md:my-0.5 max-md:pl-2',
        isOver && 'bg-drop inset-ring-2 inset-ring-link',
      )}
    >
      <button
        ref={dragRef}
        type="button"
        {...listeners}
        onClick={offer ? onAccept : onOpen}
        className={cn(
          TAP,
          'relative flex min-w-0 items-center rounded-[16px] transition-[opacity,background-color]',
          compact
            ? 'min-h-[52px] w-full justify-center px-px py-1'
            : 'w-full flex-1 gap-3 px-0 py-[5px] md:min-h-[62px] md:gap-2 md:px-1.5 md:py-1 min-[83.1875rem]:gap-[11px] min-[83.1875rem]:px-2',
          stacked &&
            'max-[77.5rem]:h-full max-[77.5rem]:flex-col max-[77.5rem]:justify-start max-[77.5rem]:gap-1 max-[77.5rem]:py-2 max-[77.5rem]:text-center',
          narrow &&
            'max-[83.1875rem]:h-full max-[83.1875rem]:flex-col max-[83.1875rem]:justify-start max-[83.1875rem]:gap-1 max-[83.1875rem]:py-2 max-[83.1875rem]:text-center',
          stacked &&
            tall &&
            'min-[77.5rem]:h-full min-[77.5rem]:flex-col min-[77.5rem]:justify-start min-[77.5rem]:gap-1 min-[77.5rem]:py-2 min-[77.5rem]:text-center',
          isDragging && 'opacity-40',
          lit && !uses && 'opacity-28',
          uses && 'bg-fill-active',
        )}
      >
        <PlateSlot
          look={look}
          offer={Boolean(offer)}
          now={status === 'next' && !offer}
          fresh={fresh}
          className={cn(
            compact
              ? 'size-11 max-w-full max-[23.375rem]:size-[38px]'
              : cn(
                  'size-[50px]',
                  offer
                    ? 'min-[77.5rem]:size-10 min-[83.1875rem]:size-[50px]'
                    : 'md:size-[52px] min-[77.5rem]:size-[46px] min-[83.1875rem]:size-[58px]',
                ),
          )}
        />
        {text}
        {compact && state.mark && !offer ? (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-[max(0px,calc(50%-25px))] size-[18px] rounded-full bg-warning-fg text-center font-sans text-[12px] leading-[18px] font-bold text-on-light"
          >
            {state.mark}
          </span>
        ) : null}
      </button>
      {offer?.more && !compact ? (
        <button
          type="button"
          aria-label={`Outra sugestão para ${mealOn(slot, clock.today)}`}
          onClick={onNext}
          className={cn(
            TAP,
            'relative grid size-11 shrink-0 place-items-center rounded-[14px] p-0 text-fg-2 hover:text-fg-1 min-[83.1875rem]:-ml-2.5',
            narrow && 'max-[83.1875rem]:absolute max-[83.1875rem]:top-0 max-[83.1875rem]:right-0',
            stacked && tall && 'min-[83.1875rem]:mt-[-6px] min-[83.1875rem]:ml-0',
          )}
        >
          <IconSwap size={16} />
        </button>
      ) : null}
    </div>
  )
}
