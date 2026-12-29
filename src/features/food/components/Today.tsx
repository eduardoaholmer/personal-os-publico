import { useEffect, useRef, useState } from 'react'

import { isCalm, Led, Pane, useCountUp } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type FoodActions, type ReadyFood } from '../hooks'
import { clock as hour, until, whole } from '../labels'
import { type Slot } from '../logic'
import {
  countsOf,
  dayLine,
  mealItems,
  plainDayLine,
  type PlateLook,
  plateOf,
  readiness,
  slotState,
} from '../readiness'
import { Ingredients, MealActions, MealFacts, MealWhen } from './MealDetail'
import { Meter, TextButton } from './parts'
import { Legend, Plate, PlateSlot } from './Plate'

const BITE_MS = 620
/** Depois de comer, o prato limpo fica à vista um instante e a mesa passa para a próxima refeição. */
const REST_MS = 2200
const TITLE = 'mesa-titulo'

const MACROS = [
  { key: 'protein', name: 'Proteína', at: 1 },
  { key: 'carbs', name: 'Carboidrato', at: 2 },
  { key: 'fat', name: 'Gordura', at: 3 },
] as const

/** O dia em números: o que já foi comido, como ele fecha e os macros. */
function Score({ food, today, onGoals }: { food: ReadyFood; today: Slot[]; onGoals: () => void }) {
  const { goal, clock, showCounts } = food
  const { today: day, closes } = countsOf(food)
  const done = today.filter((s) => s.status === 'done').length
  const shown = useCountUp(showCounts ? day.eaten[0] : 0, 700)
  if (!showCounts)
    return (
      <div className="flex items-center gap-3.5 md:gap-[26px]">
        <Led text={`${done}/${today.length}`} className="h-11 md:h-[58px]" />
        <p className="m-0 min-w-0 text-[15.5px] leading-[1.3] tracking-[-0.02em] text-fg-2 md:text-[18px]">
          <span className="sr-only">
            {done} de {today.length}
          </span>{' '}
          refeições feitas hoje
          <strong className="block font-semibold text-fg-1">{plainDayLine(today, clock)}</strong>
        </p>
      </div>
    )
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 md:gap-x-[26px] md:gap-y-5 min-[77.5rem]:grid-cols-[auto_minmax(190px,1fr)_minmax(0,1.5fr)]">
      <Led text={whole(shown)} className="h-11 md:h-[58px]" />
      <p className="m-0 text-[15.5px] leading-[1.3] tracking-[-0.02em] text-fg-2 md:text-[18px]">
        <span className="sr-only">{whole(day.eaten[0])}</span> kcal hoje
        {goal.kcal ? `, de ${whole(goal.kcal)}` : null}
        <strong className="block font-semibold text-fg-1">{dayLine(day, goal.kcal, clock)}</strong>
        {goal.kcal ? null : (
          <TextButton className="mt-1.5 text-[13.5px]! font-medium!" onClick={onGoals}>
            Escrever a minha meta
          </TextButton>
        )}
      </p>
      <ul className="col-span-full m-0 grid list-none grid-cols-3 gap-3 p-0 min-[77.5rem]:col-span-1 min-[77.5rem]:gap-4 min-[83.1875rem]:gap-[22px]">
        {MACROS.map(({ key, name, at }) => {
          const most = goal[key]
          const will = closes[at]
          const more = will > day.eaten[at] + 0.5
          return (
            <li key={key} className="min-w-0">
              <span className="flex justify-between gap-x-2 text-[13.5px] text-fg-2 max-md:flex-col md:items-baseline">
                {name}{' '}
                <span className="font-display text-[15px] font-semibold whitespace-nowrap text-fg-1 tabular">
                  {whole(day.eaten[at])} g
                </span>
              </span>
              <Meter
                className="my-[7px]"
                done={day.eaten[at]}
                plan={will}
                goal={most}
                full={most ? most * 1.1 : will}
              />
              <span className="block text-[12px] text-fg-3 tabular md:text-[12.5px]">
                {[more ? `fecha em ${whole(will)}` : '', most ? `meta ${whole(most)}` : '']
                  .filter(Boolean)
                  .join(', ') || 'sem meta'}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** As refeições de hoje, na ordem, para escolher qual fica na mesa. */
function Tray({
  food,
  today,
  picked,
  fresh,
  onPick,
}: {
  food: ReadyFood
  today: Slot[]
  picked: Slot
  fresh: string | null
  onPick: (slot: Slot) => void
}) {
  const n = today.length
  // Com muitas refeições, o nome desce para baixo do prato e a bandeja ganha outra fileira.
  const tall = n > 4
  const phone = n > 5 ? 4 : n
  const mid = n > 5 ? Math.ceil(n / 2) : n
  const wide = n > 7 ? mid : n
  return (
    <div
      role="group"
      aria-label="Refeições de hoje"
      style={{ '--phone': phone, '--mid': mid, '--wide': wide } as React.CSSProperties}
      className="-mx-2 grid grid-cols-[repeat(var(--phone),minmax(0,1fr))] gap-0.5 rounded-[22px] bg-tray p-[5px] inset-ring inset-ring-line md:mx-0 md:grid-cols-[repeat(var(--mid),minmax(0,1fr))] md:gap-1 md:rounded-[26px] md:p-1.5 min-[77.5rem]:grid-cols-[repeat(var(--wide),minmax(0,1fr))]"
    >
      {today.map((slot) => {
        const next = slot.status === 'next'
        const state = slotState(food, slot)
        return (
          <button
            key={slot.meal.id}
            type="button"
            aria-pressed={slot.meal.id === picked.meal.id}
            onClick={() => onPick(slot)}
            className={cn(
              'flex min-w-0 cursor-pointer flex-col items-center gap-[5px] rounded-[17px] border-0 bg-transparent px-0.5 py-2 text-center text-fg-1 transition-colors duration-(--dur-hover) hover:bg-hover focus-visible:shadow-focus! aria-pressed:bg-fill-active aria-pressed:inset-ring aria-pressed:inset-ring-line-strong md:gap-1.5 md:rounded-[20px] md:p-2.5',
              !tall && 'min-[77.5rem]:flex-row min-[77.5rem]:gap-3 min-[77.5rem]:text-left',
            )}
          >
            <PlateSlot
              look={plateOf(food, slot)}
              now={next}
              fresh={fresh}
              className={cn(
                'size-[58px] max-[23.375rem]:size-[50px]',
                phone > 4 && 'max-md:size-[48px] max-[23.375rem]:size-[42px]',
                !tall && 'min-[83.1875rem]:size-[72px]',
              )}
            />
            <span className="block w-full min-w-0 flex-1">
              <span
                className={cn(
                  'block truncate text-[13px] md:text-[13.5px]',
                  next ? 'font-semibold text-lume' : 'text-fg-2',
                )}
              >
                {slot.meal.name}{' '}
                <span className="max-md:sr-only">
                  {next ? until(slot.meal.at_time, food.clock.time) : hour(slot.meal.at_time)}
                </span>
              </span>{' '}
              <span className="my-px line-clamp-2 text-[14.5px] leading-[1.3] font-semibold break-words max-md:sr-only">
                {slot.name || 'Sem plano'}
              </span>{' '}
              <span className={cn('block text-[13px] font-medium tabular max-md:sr-only', state.tone)}>
                {state.text}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A mesa de hoje: os números do dia, a bandeja e o prato da refeição escolhida. */
export function Today({
  food,
  actions,
  today,
  pick,
  fresh,
  onPick,
  onHave,
  onSwap,
  onOut,
  onGoals,
}: {
  food: ReadyFood
  actions: FoodActions
  today: Slot[]
  /** A refeição escolhida; nulo, a de agora. */
  pick: string | null
  /** O ingrediente que acabou de chegar em casa. */
  fresh: string | null
  onPick: (mealId: string | null) => void
  onHave: (week: string, item: { key: string; name: string }, have: boolean) => void
  onSwap: (slot: Slot) => void
  onOut: (slot: Slot) => void
  onGoals: () => void
}) {
  const [lit, setLit] = useState<string | null>(null)
  const [bite, setBite] = useState<{ meal: string; look: PlateLook } | null>(null)
  const [clean, setClean] = useState<string | null>(null)
  const timers = useRef<number[]>([])
  const stop = () => {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
  }
  useEffect(() => stop, [])

  const slot = today.find((s) => s.meal.id === pick) ?? today.find((s) => s.status === 'next') ?? today.at(-1)
  if (!slot) return null
  const { id } = slot.meal
  const look = plateOf(food, slot)
  const { checked } = readiness(food, slot)
  const eating = bite?.meal === id
  const items = mealItems(slot)
  const week = actions.weekOfDay(slot.day)

  /** Grava na hora; a animação é só do que já aconteceu. */
  function eat() {
    if (!slot) return
    stop()
    const calm = isCalm()
    if (!calm && look.kind === 'full') setBite({ meal: id, look })
    setClean(id)
    onPick(id)
    actions.eat(slot)
    document.getElementById(TITLE)?.focus({ preventScroll: true })
    timers.current = [
      window.setTimeout(() => setBite(null), BITE_MS),
      window.setTimeout(
        () => {
          setClean(null)
          onPick(null)
          // Só acompanha quem ainda está na mesa: um painel aberto ou outro campo continua com o foco.
          const at = document.activeElement
          if (!at || at === document.body || at.id === TITLE)
            requestAnimationFrame(() => document.getElementById(TITLE)?.focus({ preventScroll: true }))
        },
        calm ? 400 : REST_MS,
      ),
    ]
  }

  return (
    <Pane
      id="mesa"
      aria-label="Hoje"
      className="scroll-mt-24 gap-4! overflow-hidden px-4! py-[18px]! md:gap-5! md:px-[26px]! md:pt-6! md:pb-[26px]!"
    >
      <Score {...{ food, today, onGoals }} />
      <Tray
        {...{ food, today, fresh }}
        picked={slot}
        onPick={(next) => {
          stop()
          setBite(null)
          setClean(null)
          onPick(next.meal.id)
        }}
      />
      <div className="grid items-center gap-4 md:grid-cols-[minmax(200px,270px)_minmax(0,1fr)] md:gap-x-[26px] md:gap-y-5 min-[77.5rem]:grid-cols-[minmax(200px,270px)_minmax(220px,1fr)_minmax(230px,1fr)] min-[83.1875rem]:grid-cols-[minmax(250px,320px)_minmax(260px,1fr)_minmax(280px,1.1fr)] min-[83.1875rem]:gap-x-[34px]">
        <div className="flex flex-col items-center gap-3.5">
          <div className="w-full max-w-[236px] dish-shadow md:max-w-[300px]">
            <Plate
              key={id}
              big
              look={eating && bite ? bite.look : look}
              now={slot.status === 'next' || eating}
              lit={lit}
              fresh={fresh}
              eating={eating}
              className={cn(clean === id && !eating && 'animate-polish')}
            />
          </div>
          {look.kind === 'full' ? <Legend slices={look.slices} /> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 max-md:text-center">
          <MealWhen food={food} slot={slot} />
          <MealFacts key={id} food={food} slot={slot} title={TITLE} className="text-[26px] md:text-[30px]" />
          <div className="mt-2.5 flex flex-col gap-3">
            <MealActions
              {...{ food, actions, slot }}
              onEat={eat}
              onSwap={() => onSwap(slot)}
              onOut={() => onOut(slot)}
            />
          </div>
        </div>
        <Ingredients
          food={food}
          items={items}
          week={week}
          check={checked}
          onLit={setLit}
          onHave={(item, have) => onHave(week, item, have)}
          className="md:col-span-full md:grid! md:grid-cols-2 md:gap-x-[26px] min-[77.5rem]:col-span-1 min-[77.5rem]:flex! max-[77.5rem]:md:[&>li:nth-child(2)]:border-t-0"
        />
      </div>
    </Pane>
  )
}
