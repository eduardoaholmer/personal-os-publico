import { useDraggable } from '@dnd-kit/core'
import { type FormEvent, useState } from 'react'

import { Button, IconPlus, Input, Pane, Sheet } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type FoodActions, type ReadyFood } from '../hooks'
import { atMeal } from '../labels'
import { dishTimes, nextSlot, rankDishes, weekOf } from '../logic'
import { dishFacts, dishPlate } from '../readiness'
import { missingFor } from '../shopping'
import { type Dish } from '../types'
import { useLines } from '../useLines'
import { capital, itemNames, words } from '../words'
import { type FoodDrag } from './drag'
import { AddFood } from './FoodLines'
import { Ideas, LivePlate } from './LivePlate'
import { SheetTop } from './MealDetail'
import { SHEET, TAP, TextButton } from './parts'
import { Plate, PlateSlot } from './Plate'

type Props = {
  food: ReadyFood
  onOpen: (dish: Dish) => void
  onNew: () => void
}

/** "✓ Tem tudo", "! Faltam 2". Prato sem ingredientes não tem o que conferir. */
export function DishState({ food, dish, week }: { food: ReadyFood; dish: Dish; week: string }) {
  if (!dish.items.length) return null
  const { length } = missingFor(dish, week, food.pantry, food.book)
  return (
    <span
      className={cn(
        'shrink-0 text-[13.5px] whitespace-nowrap',
        length ? 'font-medium text-warning-fg' : 'text-success',
      )}
    >
      {length ? `! ${length === 1 ? 'Falta' : 'Faltam'} ${length}` : '✓ Tem tudo'}
    </span>
  )
}

/** Um prato numa lista: o desenho, o nome, a conta e se dá para fazer. */
export function DishRow({
  food,
  dish,
  week,
  onOpen,
}: {
  food: ReadyFood
  dish: Dish
  week: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        TAP,
        '-mx-2.5 flex w-[calc(100%+20px)] items-center gap-3.5 rounded-[16px] px-2.5 py-2 text-[15px]',
      )}
    >
      <PlateSlot look={dishPlate(food, dish, week)} className="size-[58px]" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{dish.name}</span>{' '}
        <span className="block text-[13px] text-fg-2 tabular">{dishFacts(food, dish)}</span>
      </span>{' '}
      <DishState {...{ food, dish, week }} />
    </button>
  )
}

function Tile({
  food,
  dish,
  week,
  draggable,
  onOpen,
}: {
  food: ReadyFood
  dish: Dish
  week: string
  draggable: boolean
  onOpen: () => void
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `dish:${dish.id}`,
    data: { dishId: dish.id, name: dish.name } satisfies FoodDrag,
    disabled: !draggable,
  })
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      onClick={onOpen}
      className={cn(
        TILE,
        draggable && 'select-none [@media(hover:hover)]:cursor-grab',
        isDragging && 'opacity-40',
      )}
    >
      <PlateSlot look={dishPlate(food, dish, week)} className="mb-2 size-[92px] md:size-24" />
      <span className="text-[14px] leading-[1.3] font-semibold break-words">{dish.name}</span>{' '}
      <span className="mt-0.5 text-[12.5px] text-fg-2 tabular">{dishFacts(food, dish)}</span>
    </button>
  )
}
const TILE = cn(
  TAP,
  'flex size-full min-w-0 flex-col items-center rounded-[20px] px-1.5 pt-2.5 pb-3 text-center!',
)

/** Os pratos da pessoa, do que ela mais repete ao mais raro. Todos no computador; os primeiros no celular. */
export function DishesPane({
  food,
  phone,
  onOpen,
  onNew,
  onAll,
  className,
}: Props & {
  phone: boolean
  onAll: () => void
  className?: string
}) {
  const { data, clock, weekStart } = food
  const ranked = rankDishes(data.dishes, dishTimes(data.entries, clock.today))
  const shown = ranked.slice(0, phone ? 7 : 11)
  const week = weekOf(clock.today, weekStart)
  return (
    <Pane aria-label="Seus pratos" className={cn('gap-3! px-4! md:px-[22px]!', className)}>
      <div className="flex min-h-[34px] flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="m-0 font-display text-[17px] font-semibold tracking-[-0.02em]">Seus pratos</h2>
        {ranked.length ? (
          <span className="text-[13.5px] text-fg-3">
            {phone ? 'toque para ver' : 'arraste para a semana ou toque para ver'}
          </span>
        ) : null}
      </div>
      <ul className="-mx-2 my-0 grid list-none grid-cols-2 gap-1.5 p-0 md:grid-cols-[repeat(auto-fill,minmax(132px,1fr))]">
        {shown.map((dish) => (
          <li key={dish.id} className="min-w-0">
            <Tile {...{ food, dish, week }} draggable={!phone} onOpen={() => onOpen(dish)} />
          </li>
        ))}
        <li>
          <button type="button" onClick={onNew} className={TILE}>
            <span className="mb-2 grid size-[92px] place-items-center md:size-24">
              <span className="block w-[86%]">
                <Plate look={{ kind: 'empty', slices: [], scale: 1 }} />
              </span>
            </span>
            <span className="text-[14px] leading-[1.3] font-semibold">Novo prato</span>{' '}
            <span className="mt-0.5 text-[12.5px] text-fg-2">em uma linha</span>
          </button>
        </li>
      </ul>
      {ranked.length > shown.length ? (
        <TextButton className="mt-auto self-start py-1 text-[13.5px]! font-medium!" onClick={onAll}>
          Ver todos os {ranked.length}
        </TextButton>
      ) : null}
    </Pane>
  )
}

/** Todos os pratos, com a busca por nome ou ingrediente. */
export function DishesSheet({ food, onOpen, onNew, onClose }: Props & { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const { data, clock, weekStart } = food
  const asked = words(query)
  const found = rankDishes(data.dishes, dishTimes(data.entries, clock.today)).filter((d) => {
    const own = [d.name, ...d.items.map((i) => i.name)].flatMap(words)
    return asked.every((q) => own.some((w) => w.startsWith(q)))
  })
  return (
    <Sheet low open onClose={onClose} label="Seus pratos">
      <div className={cn(SHEET, 'max-md:min-h-[70dvh]')}>
        <SheetTop onClose={onClose}>
          <h2 className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em]">
            Seus pratos
          </h2>
        </SheetTop>
        <Input
          label="Procurar por nome ou ingrediente"
          autoComplete="off"
          placeholder="frango"
          value={query}
          inputClassName="max-md:text-[16px]"
          onChange={(e) => setQuery(e.target.value)}
        />
        {found.length ? (
          <ul aria-label="Pratos" className="m-0 list-none p-0">
            {found.map((dish) => (
              <li key={dish.id}>
                <DishRow
                  {...{ food, dish }}
                  week={weekOf(clock.today, weekStart)}
                  onOpen={() => onOpen(dish)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[14.5px] text-fg-2">
            {asked.length ? 'Nenhum prato com esse nome ou ingrediente.' : 'Nenhum prato ainda.'}
          </p>
        )}
        <Button variant="glass" className="mt-auto" onClick={onNew}>
          <IconPlus size={16} />
          Novo prato
        </Button>
      </div>
    </Sheet>
  )
}

/** Antes do primeiro prato: só uma pergunta, e o resto da tela sai da resposta. */
export function FirstDish({
  food,
  actions,
  onMeal,
}: {
  food: ReadyFood
  actions: FoodActions
  /** Anotar só uma refeição, sem prato. */
  onMeal: () => void
}) {
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  const lines = useLines([], food.book)
  const items = lines.items()
  const next = nextSlot(food.data, food.clock)

  function submit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (!items.length) {
      document.getElementById('primeiro-prato')?.focus()
      return
    }
    const dish = actions.saveDish(null, {
      name: (capital(name.trim()) || itemNames(items)).slice(0, 80),
      items: items.slice(0, 60),
      servings: 1,
      prep_minutes: null,
      freezer: false,
    })
    if (next && !next.entry)
      actions.fill(
        [{ slot: next, what: { place: 'home', name: dish.name, dish } }],
        `${dish.name} entrou ${atMeal(next, food.clock.today)}`,
      )
  }

  return (
    <Pane aria-label="Primeiro prato" className="gap-[22px]! px-4! py-5! md:p-7!">
      <div className="flex flex-col gap-1.5">
        <h2 className="m-0 font-display text-[24px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[28px]">
          O que você costuma comer?
        </h2>
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {food.showCounts
            ? 'Escreva um prato de sempre. O plano, as compras e as calorias saem dele.'
            : 'Escreva um prato de sempre. O plano e as compras saem dele.'}
        </p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-[18px]">
        <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)] md:gap-5">
          <Input
            label="Nome do prato (opcional)"
            autoComplete="off"
            maxLength={80}
            placeholder="Almoço de sempre"
            value={name}
            inputClassName="max-md:text-[16px]"
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <AddFood
              id="primeiro-prato"
              lines={lines}
              label="O que vai no prato"
              placeholder="arroz 6 colheres, feijão 1 concha, 1 bife, alface"
            />
            {tried && !items.length ? (
              <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
                ! Escreva ao menos um ingrediente.
              </p>
            ) : null}
          </div>
        </div>
        <Ideas text={lines.text} onText={lines.setText} />
        <LivePlate {...{ food, items }} label="O prato" list />
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <TextButton className="py-2 text-[13.5px]! font-medium!" onClick={onMeal}>
            Anotar só uma refeição, sem prato
          </TextButton>
          <Button type="submit" className="max-md:w-full">
            Criar prato
          </Button>
        </div>
      </form>
    </Pane>
  )
}
