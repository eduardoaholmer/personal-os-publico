import { type FormEvent, useState } from 'react'

import { Button, Input, Sheet } from '@/components/ui'
import { cn } from '@/lib/cn'
import { weekdayOf } from '@/lib/dates'

import { type FoodActions, type Plan, type ReadyFood, type WeekView } from '../hooks'
import { inMeal, mealName, mealOn, WEEKDAY_SHORT } from '../labels'
import { dishTimes, isMissed, isOpen, rankDishes, type Slot } from '../logic'
import { decimal, readFoods, toIngredient } from '../phrase'
import { plateOf, slotState } from '../readiness'
import { missingFor } from '../shopping'
import { type Dish, type Place } from '../types'
import { capital, itemNames, stem, words } from '../words'
import { DishRow } from './Dishes'
import { slotKey } from './drag'
import { LivePlate } from './LivePlate'
import { SheetTop } from './MealDetail'
import { Pill, SHEET, Stepper, TextButton } from './parts'
import { PlateSlot } from './Plate'

type Where = Exclude<Place, 'skipped'>
const PLACES: Array<[Where, string]> = [
  ['home', 'Em casa'],
  ['out', 'Fora'],
  ['leftover', 'Sobras'],
]

const Places = ({ value, onPick }: { value: Where; onPick: (place: Where) => void }) => (
  <div role="group" aria-label="Onde" className="flex flex-wrap gap-2">
    {PLACES.map(([place, name]) => (
      <Pill key={place} on={value === place} onClick={() => onPick(place)}>
        {name}
      </Pill>
    ))}
  </div>
)

/** Escolher o prato de uma refeição, ou escrever o que vai ser. Vale no toque, com "Desfazer". */
export function SwapSheet({
  food,
  actions,
  view,
  slot,
  onNewDish,
  onClose,
}: {
  food: ReadyFood
  actions: FoodActions
  view: WeekView
  slot: Slot
  /** O texto vira os ingredientes quando já diz as quantidades. */
  onNewDish: (name: string, ingredients?: string) => void
  onClose: () => void
}) {
  const { data, clock, pantry, book, showCounts } = food
  const { entry, day, meal } = slot
  const [text, setText] = useState('')
  const [place, setPlace] = useState<Where>('home')
  const [all, setAll] = useState(false)
  const week = actions.weekOfDay(day)
  const planned = entry && entry.place !== 'skipped' ? entry : null
  const where = planned && planned.place !== 'skipped' ? planned.place : 'home'
  /** O que já passou não se planeja mais: escolher é dizer que comeu. */
  const marks = slot.status === 'done' || isMissed(slot, clock)

  const typed = text.trim()
  const asked = words(typed)
  const here = new Map<string, number>()
  for (const e of data.entries)
    if (!e.deleted_at && e.eaten_at && e.dish_id && e.meal_id === meal.id)
      here.set(e.dish_id, (here.get(e.dish_id) ?? 0) + 1)
  const lacking = (dish: Dish) => missingFor(dish, week, pantry, book).length
  const ranked = rankDishes(data.dishes, dishTimes(data.entries, clock.today))
    .filter((d) => d.id !== planned?.dish_id)
    .sort((a, b) => Number(here.has(b.id)) - Number(here.has(a.id)) || lacking(a) - lacking(b))
  const matches = asked.length
    ? ranked.filter((d) => asked.every((q) => words(d.name).some((w) => w.startsWith(q))))
    : ranked
  const exact = matches.find((d) => stem(d.name) === stem(typed))
  const shown = all || asked.length ? matches : matches.slice(0, 8)

  const reading = typed ? readFoods(typed, book).map(toIngredient) : []
  const measured = reading.some((i) => i.grams)
  const newName = measured ? itemNames(reading) : capital(typed)

  // As vazias da semana: primeiro a mesma refeição em outros dias.
  const free = view.slots
    .filter((s) => isOpen(s, clock) && slotKey(s) !== slotKey(slot))
    .sort((a, b) => Number(b.meal.id === meal.id) - Number(a.meal.id === meal.id))
    .slice(0, 6)

  function put(what: Plan) {
    if (marks) actions.eat(slot, what)
    else actions.fill([{ slot, what }], capital(what.name), mealOn(slot, clock.today))
    onClose()
  }
  const pick = (dish: Dish) => put({ place: 'home', name: dish.name, dish })
  const write = () => put({ place, name: newName, items: measured ? reading : null })
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!typed) return
    const [first] = matches
    if (first) pick(first)
    else write()
  }

  return (
    <Sheet low open onClose={onClose} label={capital(mealOn(slot, clock.today))}>
      <form noValidate onSubmit={submit} className={cn(SHEET, 'gap-4! max-md:min-h-[70dvh]')}>
        <SheetTop onClose={onClose}>
          <h2 className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em]">
            {capital(mealOn(slot, clock.today))}
          </h2>
        </SheetTop>
        {planned ? (
          <section
            aria-label={marks ? 'O que está marcado' : 'No plano'}
            className="flex flex-col gap-3 rounded-[20px] bg-fill p-3.5 inset-ring inset-ring-line"
          >
            <div className="flex items-center gap-3.5">
              <PlateSlot look={plateOf(food, slot)} className="size-[58px]" />
              <p className="m-0 min-w-0 flex-1 text-[15px]">
                <span className="block font-semibold break-words">{slot.name}</span>{' '}
                <span className={cn('block text-[13px] tabular', slotState(food, slot).tone)}>
                  {slotState(food, slot).text}
                </span>
              </p>
            </div>
            {planned.eaten_at ? null : (
              <>
                <Places value={where} onPick={(next) => actions.setPlace(slot, next)} />
                {slot.dish?.items.length && showCounts ? (
                  <div className="flex items-center gap-3">
                    <span className="flex-1 text-[13.5px] text-fg-2">Quanto você come</span>
                    <Stepper
                      label="porções"
                      value={planned.portions}
                      text={`${decimal(planned.portions)} ${planned.portions >= 2 ? 'porções' : 'porção'}`}
                      onLess={() => actions.setPortions(slot, Math.max(0.5, planned.portions - 0.5))}
                      onMore={() => actions.setPortions(slot, Math.min(50, planned.portions + 0.5))}
                    />
                  </div>
                ) : null}
              </>
            )}
            <div className="flex flex-wrap gap-2.5 *:flex-1">
              {day <= clock.today && !planned.eaten_at ? (
                <Button
                  variant="glass"
                  onClick={() => {
                    actions.skip(slot)
                    onClose()
                  }}
                >
                  Não comi
                </Button>
              ) : null}
              <Button
                variant="glass"
                className="text-danger-soft!"
                onClick={() => {
                  actions.clear(slot)
                  onClose()
                }}
              >
                Tirar do plano
              </Button>
            </div>
          </section>
        ) : null}
        <Input
          label={
            marks ? 'Procurar um prato ou escrever o que foi' : 'Procurar um prato ou escrever o que vai ser'
          }
          autoComplete="off"
          enterKeyHint="done"
          maxLength={120}
          placeholder={ranked[0]?.name.toLowerCase() ?? 'omelete com salada'}
          value={text}
          inputClassName="max-md:text-[16px]"
          onChange={(e) => setText(e.target.value)}
        />
        {matches.length ? (
          <section aria-label="Seus pratos" className="flex flex-col gap-1">
            {here.size && !asked.length ? (
              <p className="m-0 text-[13.5px] text-fg-2">
                Primeiro os que você costuma comer {inMeal(slot)}.
              </p>
            ) : null}
            <ul className="m-0 list-none p-0">
              {shown.map((dish) => (
                <li key={dish.id}>
                  <DishRow {...{ food, dish, week }} onOpen={() => pick(dish)} />
                </li>
              ))}
            </ul>
            {matches.length > shown.length ? (
              <TextButton className="self-start py-2 text-[13.5px]!" onClick={() => setAll(true)}>
                Ver mais {matches.length - shown.length}
              </TextButton>
            ) : null}
          </section>
        ) : !typed ? (
          <p className="m-0 text-[14.5px] leading-normal text-fg-2">
            {showCounts
              ? 'Um prato com ingredientes faz a lista de compras e a conta do dia. Escreva o nome para criar.'
              : 'Um prato com ingredientes faz a lista de compras. Escreva o nome para criar.'}
          </p>
        ) : null}
        {typed && !exact ? (
          <section
            aria-label="O que você escreveu"
            className="flex flex-col gap-3.5 rounded-[20px] bg-fill p-3.5 inset-ring inset-ring-line"
          >
            {measured ? (
              <LivePlate {...{ food, items: reading }} label="Conta da refeição" noun="alimento" />
            ) : (
              <p className="m-0 text-[15px] font-semibold break-words">{newName}</p>
            )}
            <Places value={place} onPick={setPlace} />
            <Button onClick={write}>{marks ? 'Marcar que comi' : 'Pôr no plano'}</Button>
            {place === 'home' ? (
              <TextButton
                className="self-start py-1 text-left whitespace-normal!"
                onClick={() => onNewDish(newName, measured ? typed : undefined)}
              >
                + Criar o prato “{newName}”, com ingredientes
              </TextButton>
            ) : null}
          </section>
        ) : null}
        {day <= clock.today && !entry ? (
          <Button
            variant="glass"
            className="mt-auto"
            onClick={() => {
              actions.skip(slot)
              onClose()
            }}
          >
            Não comi
          </Button>
        ) : null}
        {planned && !marks && free.length ? (
          <div role="group" aria-label="Repetir também em" className="flex flex-col gap-2">
            <h3 className="m-0 font-sans text-[13px] font-medium text-fg-3">Repetir também em</h3>
            <div className="flex flex-wrap gap-2">
              {free.map((s) => (
                <Pill
                  key={slotKey(s)}
                  onClick={() =>
                    actions.fill(
                      [
                        {
                          slot: s,
                          what: {
                            place: where,
                            name: slot.name,
                            dish: slot.dish,
                            items: planned.items,
                            portions: planned.portions,
                          },
                        },
                      ],
                      slot.name,
                      mealOn(s, clock.today),
                    )
                  }
                >
                  {s.day === clock.today ? 'Hoje' : WEEKDAY_SHORT[weekdayOf(s.day)]}, {mealName(s)}
                </Pill>
              ))}
            </div>
          </div>
        ) : null}
      </form>
    </Sheet>
  )
}
