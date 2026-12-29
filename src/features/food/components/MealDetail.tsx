import { type ReactNode, useState } from 'react'

import { Button, IconCheck, IconClose, Sheet, SlideButton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { isFree } from '../aisles'
import { type Count } from '../count'
import { type FoodActions, type ReadyFood } from '../hooks'
import { atMeal, clock as hour, count, mealOn, until, whole } from '../labels'
import { isOut, type Slot } from '../logic'
import { amountText } from '../phrase'
import { groupIn, keyIn } from '../plate'
import { mealItems, type PlateLook, plateOf, readiness } from '../readiness'
import { lacksIn } from '../shopping'
import { type Dish, type Ingredient } from '../types'
import { capital, listText } from '../words'
import { GROUPS } from './groups'
import { SHEET } from './parts'
import { Legend, Plate } from './Plate'

/** "Almoço, 12:30, em 40 min". A de agora em amarelo. */
export function MealWhen({ food, slot }: { food: ReadyFood; slot: Slot }) {
  const { today, time } = food.clock
  const next = slot.status === 'next'
  const name = slot.day === today ? slot.meal.name : capital(mealOn(slot, today))
  return (
    <span className={cn('text-[13.5px]', next ? 'font-semibold text-lume' : 'text-fg-2')}>
      {name}, {hour(slot.meal.at_time)}
      {next ? `, ${until(slot.meal.at_time, time)}` : null}
    </span>
  )
}

/** O que é, quanto conta e se dá para fazer. */
export function MealFacts({
  food,
  slot,
  title,
  className,
}: {
  food: ReadyFood
  slot: Slot
  /** Para levar o foco até aqui quando a refeição muda. */
  title?: string
  className?: string
}) {
  const { entry, dish } = slot
  const { lacking, checked, counted, kcal } = readiness(food, slot)
  const done = slot.status === 'done'
  const skipped = entry?.place === 'skipped'
  const missed = !entry && slot.status !== 'next' && plateOf(food, slot).kind === 'none'
  const portions = entry?.portions ?? 1
  const facts = [
    counted ? `${whole(counted.nums[1])} g de proteína` : '',
    portions === 1 ? '' : count(portions, 'porção', 'porções').replace('.', ','),
    dish?.prep_minutes && !done ? `${dish.prep_minutes} min de preparo` : '',
  ].filter(Boolean)
  return (
    <>
      <h2
        id={title}
        tabIndex={title ? -1 : undefined}
        className={cn(
          'm-0 rounded-item font-display leading-[1.1] font-semibold tracking-[-0.03em] text-balance break-words outline-none focus-visible:shadow-focus',
          className,
        )}
      >
        {skipped ? 'Você pulou' : slot.name || (missed ? 'Sem registro' : 'Ainda sem plano')}
      </h2>
      {!entry ? (
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {missed ? 'Você não anotou esta refeição.' : 'Escolha um prato seu ou escreva o que vai ser.'}
        </p>
      ) : skipped ? null : (
        <>
          {kcal || facts.length || food.showCounts ? (
            <p className="m-0 text-[14.5px] leading-normal text-fg-2">
              {kcal ? (
                <strong className="font-semibold text-fg-1">{kcal}</strong>
              ) : food.showCounts ? (
                'Sem conta de calorias'
              ) : null}
              {(kcal || food.showCounts) && facts.length ? ', ' : null}
              {facts.join(', ')}
            </p>
          ) : null}
          <p className="m-0 text-[14.5px] leading-normal">
            {done ? (
              <span className="font-medium text-success">✓ Você já comeu</span>
            ) : isOut(slot) ? (
              <span className="text-fg-2">Fora de casa, nada para comprar.</span>
            ) : entry.place === 'leftover' ? (
              <span className="text-fg-2">Sobras, nada para comprar.</span>
            ) : checked ? (
              lacking.length ? (
                <span className="font-semibold text-warning-fg">
                  ! {lacking.length === 1 ? 'Falta' : 'Faltam'}{' '}
                  {lacking.length > 3
                    ? count(lacking.length, 'item', 'itens')
                    : listText(lacking).toLowerCase()}
                </span>
              ) : (
                <span className="font-medium text-success">✓ Tem tudo em casa</span>
              )
            ) : null}
          </p>
        </>
      )}
    </>
  )
}

/** O que dá para fazer com a refeição, conforme o dia dela. */
export function MealActions({
  food,
  actions,
  slot,
  onEat,
  onSwap,
  onOut,
}: {
  food: ReadyFood
  actions: FoodActions
  slot: Slot
  /** Marcar que comeu, com a animação do prato quando ela existe. */
  onEat: () => void
  onSwap: () => void
  onOut: () => void
}) {
  const { today } = food.clock
  const { entry } = slot
  const past = slot.day < today
  const pair = 'flex flex-wrap gap-3 *:flex-1 max-[23.375rem]:*:px-2.5'
  const other = (
    <Button variant="glass" onClick={onOut}>
      Comi outra coisa
    </Button>
  )
  if (slot.status === 'done')
    return (
      <div className="flex flex-wrap gap-3 max-md:justify-center">
        <Button variant="glass" onClick={() => actions.uneat(slot)}>
          Desmarcar
        </Button>
      </div>
    )
  if (!entry)
    return (
      <div className={pair}>
        <Button onClick={onSwap}>Escolher prato</Button>
        {slot.day <= today ? other : null}
      </div>
    )
  if (slot.day === today)
    return (
      <>
        <SlideButton onDone={onEat}>Deslize quando comer</SlideButton>
        <div className={pair}>
          <Button variant="glass" onClick={onSwap}>
            Trocar
          </Button>
          {other}
        </div>
      </>
    )
  if (past)
    return (
      <div className={pair}>
        <Button onClick={onEat}>
          <IconCheck size={16} />
          Comi
        </Button>
        {other}
      </div>
    )
  return (
    <div className={pair}>
      <Button variant="glass" onClick={onSwap}>
        Trocar
      </Button>
      <Button variant="glass" className="text-danger-soft!" onClick={() => actions.clear(slot)}>
        Tirar do plano
      </Button>
    </div>
  )
}

/** Os ingredientes escritos, com o que tem e o que falta. Tocar em "Falta" já põe em casa. */
export function Ingredients({
  food,
  items,
  week,
  check,
  onLit,
  onHave,
  className,
}: {
  food: ReadyFood
  items: Ingredient[]
  /** A semana a que a despensa se refere. */
  week: string
  /** Só um prato feito em casa, que ainda não foi comido, tem o que conferir. */
  check: boolean
  onLit?: (key: string | null) => void
  onHave: (item: { key: string; name: string }, have: boolean) => void
  className?: string
}) {
  const { book, pantry } = food
  const lacks = lacksIn(week, pantry, book)
  if (!items.length) return null
  return (
    <ul aria-label="Ingredientes" className={cn('m-0 flex list-none flex-col p-0', className)}>
      {items.map((item, index) => {
        const missing = check && lacks(item)
        const key = keyIn(item, book)
        const amount = amountText(item)
        return (
          <li
            key={index}
            onPointerEnter={(event) => event.pointerType === 'mouse' && onLit?.(key)}
            onPointerLeave={(event) => event.pointerType === 'mouse' && onLit?.(null)}
            onFocus={() => onLit?.(key)}
            onBlur={() => onLit?.(null)}
            className="flex min-h-[52px] items-center gap-3 border-t border-divider text-[14.5px] first:border-t-0"
          >
            <i
              aria-hidden="true"
              className={cn('size-3 shrink-0 rounded-full', GROUPS[groupIn(item, book)].dot)}
            />
            <span className="min-w-0 flex-1 py-1.5 break-words">
              <span className="font-semibold">{item.name}</span>{' '}
              <span className="ml-1 text-[13px] whitespace-nowrap text-fg-2">{amount}</span>
            </span>
            {check && !isFree(item.name) ? (
              <button
                type="button"
                onClick={() => onHave({ key, name: book.buyName(item) }, missing)}
                className={cn(
                  'min-h-11 min-w-[78px] shrink-0 cursor-pointer rounded-item border-0 bg-transparent p-0 text-right text-[13.5px] focus-visible:shadow-focus',
                  missing ? 'font-semibold text-warning-fg' : 'font-medium text-success',
                )}
              >
                <span className="sr-only">{item.name}:</span> {missing ? '! Falta' : '✓ Tem'}
                <span className="sr-only">. Mudar para {missing ? 'tem' : 'falta'}</span>
              </button>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/** O topo de um painel: o que é, à esquerda, e o fechar. */
export const SheetTop = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <div className="-mt-1.5 -mr-1.5 flex items-center gap-3">
    <div className="min-w-0 flex-1">{children}</div>
    <Button variant="icon" size="sm" aria-label="Fechar" onClick={onClose}>
      <IconClose />
    </Button>
  </div>
)

type SheetProps = { food: ReadyFood; actions: FoodActions; onClose: () => void }

/** Uma refeição de outro dia, com o mesmo prato grande da mesa. */
export function SlotSheet({
  food,
  actions,
  slot,
  onSwap,
  onOut,
  onHave,
  onClose,
}: SheetProps & {
  slot: Slot
  onSwap: () => void
  onOut: () => void
  onHave: (item: { key: string; name: string }, have: boolean) => void
}) {
  const [lit, setLit] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const look = plateOf(food, slot)
  const { checked } = readiness(food, slot)
  const week = actions.weekOfDay(slot.day)
  return (
    <Sheet low open onClose={onClose} label={capital(mealOn(slot, food.clock.today))}>
      <div className={SHEET}>
        <SheetTop onClose={onClose}>
          <MealWhen food={food} slot={slot} />
        </SheetTop>
        <div className="mx-auto w-full max-w-[230px] dish-shadow">
          <Plate big look={look} lit={lit} fresh={fresh} />
        </div>
        {look.kind === 'full' ? <Legend slices={look.slices} className="mx-auto" /> : null}
        <div className="flex flex-col gap-2">
          <MealFacts food={food} slot={slot} className="text-[24px]" />
        </div>
        <Ingredients
          food={food}
          items={mealItems(slot)}
          week={week}
          check={checked}
          onLit={setLit}
          onHave={(item, have) => {
            onHave(item, have)
            setFresh(have ? item.key : null)
          }}
        />
        <div className="mt-auto flex flex-col gap-3">
          <MealActions
            {...{ food, actions, slot, onSwap, onOut }}
            onEat={() => {
              actions.eat(slot)
              onClose()
            }}
          />
        </div>
      </div>
    </Sheet>
  )
}

/** Um prato seu: o que leva, quanto conta e o atalho para o plano. */
export function DishSheet({
  food,
  actions,
  dish,
  look,
  counted,
  macros,
  target,
  times,
  week,
  onHave,
  onEdit,
  onClose,
}: SheetProps & {
  dish: Dish
  look: PlateLook
  counted: Count | null
  macros: string
  /** A próxima refeição vazia. */
  target: Slot | null
  times: string
  week: string
  onHave: (item: { key: string; name: string }, have: boolean) => void
  onEdit: () => void
}) {
  const [lit, setLit] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  return (
    <Sheet low open onClose={onClose} label={dish.name}>
      <div className={SHEET}>
        <SheetTop onClose={onClose}>
          <h2 className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em] break-words">
            {dish.name}
          </h2>
        </SheetTop>
        <div className="mx-auto w-full max-w-[240px] dish-shadow">
          <Plate big look={look} lit={lit} fresh={fresh} />
        </div>
        <Legend slices={look.slices} className="mx-auto" />
        <div className="flex flex-col gap-1 text-[14.5px] leading-normal text-fg-2">
          <p className="m-0">
            {counted ? (
              <>
                <strong className="font-semibold text-fg-1">
                  {counted.missing ? 'ao menos ' : ''}
                  {whole(counted.nums[0])} kcal
                </strong>
                , {macros}.{' '}
              </>
            ) : food.showCounts ? (
              'Sem conta de calorias. '
            ) : null}
            {dish.prep_minutes ? `${dish.prep_minutes} min de preparo.` : null}
          </p>
          <p className="m-0 text-[13px] text-fg-3">{times}</p>
        </div>
        <Ingredients
          food={food}
          items={dish.items}
          week={week}
          check
          onLit={setLit}
          onHave={(item, have) => {
            onHave(item, have)
            setFresh(have ? item.key : null)
          }}
        />
        <div className="mt-auto flex flex-wrap gap-3 *:flex-1">
          <Button variant="glass" onClick={onEdit}>
            Editar prato
          </Button>
          {target ? (
            <Button
              className="h-auto whitespace-normal"
              onClick={() => {
                actions.fill(
                  [{ slot: target, what: { place: 'home', name: dish.name, dish } }],
                  dish.name,
                  mealOn(target, food.clock.today),
                )
                onClose()
              }}
            >
              Pôr {atMeal(target, food.clock.today)}
            </Button>
          ) : null}
        </div>
      </div>
    </Sheet>
  )
}
