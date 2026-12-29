import { type FormEvent, useState } from 'react'

import {
  Button,
  EmptyState,
  IconCheck,
  IconClose,
  IconPlus,
  Input,
  Pane,
  Select,
  Sheet,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, weekdayShort } from '@/lib/dates'

import { AISLES } from '../data/aisles'
import { type FoodActions, type ReadyFood, type WeekView } from '../hooks'
import { count, forDay, mealName, mealOn, weekday, weekTitle } from '../labels'
import { type Slot, slotsOf } from '../logic'
import { groupIn } from '../plate'
import { plateOf } from '../readiness'
import { basics, byAisle, type ShopItem } from '../shopping'
import { capital, listText } from '../words'
import { GROUPS } from './groups'
import { SheetTop } from './MealDetail'
import { IconCold } from './meal-icons'
import { Big, SHEET, TAP, TextButton, Tick } from './parts'
import { Plate } from './Plate'

type Props = {
  food: ReadyFood
  actions: FoodActions
  view: WeekView
}

const Bar = ({ got, total }: { got: number; total: number }) => (
  <span aria-hidden="true" className="relative block h-2 overflow-hidden rounded-full bg-track">
    <span
      className="absolute inset-y-0 left-0 rounded-full bg-success"
      style={{ width: `${total ? (got / total) * 100 : 0}%` }}
    />
  </span>
)

/** Quantos itens aparecem antes de "Ver mais". */
const FIRST = 9
type Order = 'day' | 'aisle'
const ORDERS: Array<[Order, string]> = [
  ['day', 'Por dia'],
  ['aisle', 'Por corredor'],
]

/** Compras: o que falta para os pratos do plano, do que é para já ao que é para depois. */
export function Shopping({
  food,
  actions,
  view,
  onHave,
  onLit,
  onMarket,
  current,
  className,
}: Props & {
  current: string
  className?: string
  onHave: (item: ShopItem, have: boolean) => void
  /** O item sob o cursor acende os pratos da semana que o usam. */
  onLit: (key: string | null) => void
  onMarket: () => void
}) {
  const { data, clock } = food
  const { list, start } = view
  const { today } = clock
  const [order, setOrder] = useState<Order>('day')
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const [more, setMore] = useState(false)
  // O que se marca agora fica no lugar, riscado, para dar para voltar atrás; o que já estava em casa se recolhe.
  const [touched, setTouched] = useState<string[]>([])
  const left = list.filter((i) => !i.got).length
  const shown = list.filter((i) => !i.got || touched.includes(i.key))
  const home = list.filter((i) => i.got && !touched.includes(i.key))
  const now = start === current
  const end = now ? `até ${weekday(addDays(start, 6))}` : `para a semana de ${weekTitle(start).days}`
  const tomorrow = addDays(today, 1)
  const frozen = view.days.includes(today)
    ? slotsOf(data, tomorrow, clock).filter(
        (s) => s.dish?.freezer && s.entry?.place === 'home' && !s.entry.eaten_at,
      )
    : []

  const days = [
    { title: 'Para hoje', items: shown.filter((i) => i.day === today), cold: [] as Slot[] },
    { title: 'Para amanhã', items: shown.filter((i) => i.day === tomorrow), cold: frozen },
    {
      title: capital(end),
      items: shown.filter((i) => i.day && i.day > tomorrow),
      cold: [],
    },
    { title: 'Você pôs na lista', items: shown.filter((i) => !i.day), cold: [] },
  ]
  const groups =
    order === 'day'
      ? days
      : [
          ...byAisle(shown).map(({ aisle, items }) => ({
            title: aisle as string,
            items,
            cold: [] as Slot[],
          })),
          { title: 'Em casa', items: [], cold: frozen },
        ]

  // A primeira lista de uma semana é comprida: o que é para depois espera um toque.
  let room = more || shown.length <= FIRST + 2 ? Infinity : FIRST
  const cut = groups.map(({ items, ...group }) => {
    const first = items.slice(0, room)
    room -= first.length
    return { ...group, items: first }
  })
  const hidden = shown.length - cut.reduce((sum, { items }) => sum + items.length, 0)

  function toggle(item: ShopItem) {
    setTouched(touched.includes(item.key) ? touched : [...touched, item.key])
    onHave(item, !item.got)
  }
  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    actions.addItem(start, text)
    setText('')
    // O item novo pode cair depois do corte: a lista abre para ele aparecer.
    setMore(true)
  }

  return (
    <Pane aria-label="Compras" className={cn('gap-2! px-4! md:px-[22px]!', className)}>
      <div className="mb-1 flex min-h-[34px] flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="m-0 font-display text-[17px] font-semibold tracking-[-0.02em]">Compras</h2>
        {list.length ? (
          <span role="status" className="text-[13.5px] text-fg-3">
            {left ? `${count(left, 'item falta', 'itens faltam')} ${end}` : 'tudo comprado'}
          </span>
        ) : null}
      </div>
      {list.length || frozen.length ? (
        <>
          <div
            role="group"
            aria-label="Ordem da lista"
            className="mb-1 flex gap-1 rounded-full bg-tray p-1 inset-ring inset-ring-line"
          >
            {ORDERS.map(([value, name]) => (
              <button
                key={value}
                type="button"
                aria-pressed={order === value}
                onClick={() => setOrder(value)}
                className="min-h-11 flex-1 cursor-pointer rounded-full border-0 bg-transparent text-[13.5px] font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus! aria-pressed:bg-fill-active aria-pressed:text-fg-1 aria-pressed:inset-ring aria-pressed:inset-ring-line-strong"
              >
                {name}
              </button>
            ))}
          </div>
          {cut.map(({ title, items, cold }) =>
            items.length || cold.length ? (
              <section key={title} aria-label={title}>
                <h3 className="m-0 pt-1 font-sans text-[13px] font-medium text-fg-3">{title}</h3>
                <ul className="m-0 list-none p-0">
                  {cold.map((slot) => (
                    <ColdRow key={slot.meal.id} {...{ slot, actions, today }} byDay={order === 'day'} />
                  ))}
                  {items.map((item) => (
                    <li key={item.key}>
                      <ItemRow {...{ food, item, onLit }} onToggle={() => toggle(item)} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {hidden ? (
            <TextButton className="self-start py-2 text-[13.5px]! font-medium!" onClick={() => setMore(true)}>
              Ver mais {hidden}
            </TextButton>
          ) : null}
          {home.length ? (
            <section aria-label="Já em casa">
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                className={cn(
                  TAP,
                  '-mx-2.5 flex min-h-11 items-center gap-2 rounded-[14px] px-2.5 text-[13.5px] text-fg-2',
                )}
              >
                <span className="text-success">✓</span> {count(home.length, 'item', 'itens')} já em casa
                <span className="font-medium text-link">{all ? 'Esconder' : 'Ver'}</span>
              </button>
              {all ? (
                <ul className="m-0 list-none p-0">
                  {home.map((item) => (
                    <li key={item.key}>
                      <ItemRow {...{ food, item, onLit }} onToggle={() => onHave(item, false)} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
        </>
      ) : (
        <div className="py-5 text-center text-[14.5px] leading-normal text-fg-2">
          <strong className="block font-display text-[16px] font-semibold text-fg-1">
            {view.slots.some((s) => s.dish) ? 'Nada para comprar' : 'A lista se faz sozinha'}
          </strong>
          {view.slots.some((s) => s.dish)
            ? 'O que está no plano já está em casa.'
            : 'Ela junta o que falta para os pratos do plano.'}
        </div>
      )}
      <form onSubmit={add} className="mt-auto flex items-center gap-2.5 pt-3">
        <input
          aria-label="Pôr um item na lista"
          placeholder="Pôr um item na lista"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={80}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-[46px] min-w-0 flex-1 rounded-[15px] border border-line-field bg-field px-4 text-[14.5px] text-fg-1 caret-lume outline-none placeholder:text-fg-3 focus:border-lume-line max-md:text-[16px]"
        />
        <Button type="submit" variant="icon" aria-label="Adicionar à lista" disabled={!text.trim()}>
          <IconPlus />
        </Button>
      </form>
      {list.length ? (
        <TextButton className="self-start py-1 text-[13.5px]! font-medium!" onClick={onMarket}>
          Abrir para usar no mercado
        </TextButton>
      ) : null}
    </Pane>
  )
}

const ROW = cn(
  TAP,
  '-mx-2.5 flex min-h-[54px] w-[calc(100%+20px)] items-center gap-3.5 rounded-[14px] px-2.5 py-1.5 text-[14.5px]',
)

/** O anel tem a cor do grupo e enche quando o item chega em casa. */
const Ring = ({
  on,
  ring,
  fill,
  children,
}: {
  on: boolean
  ring: string
  fill: string
  children?: React.ReactNode
}) => (
  <span
    aria-hidden="true"
    className={cn(
      'grid size-[26px] shrink-0 place-items-center rounded-full border-[2.5px] text-on-light transition-colors',
      ring,
      on && fill,
    )}
  >
    {on ? <IconCheck size={14} strokeWidth={3} /> : children}
  </span>
)

function ItemRow({
  food,
  item,
  onLit,
  onToggle,
}: {
  food: ReadyFood
  item: ShopItem
  onLit: (key: string | null) => void
  onToggle: () => void
}) {
  const { today } = food.clock
  const [first, ...others] = item.meals
  const look = GROUPS[groupIn({ name: item.name, food: first ? foodOf(first, item, food) : null }, food.book)]
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={item.got}
      onClick={onToggle}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onLit(item.key)}
      onPointerLeave={(event) => event.pointerType === 'mouse' && onLit(null)}
      onFocus={(event) => event.currentTarget.matches(':focus-visible') && onLit(item.key)}
      onBlur={() => onLit(null)}
      className={ROW}
    >
      <Ring on={item.got} ring={look.ring} fill={look.dot} />
      <span className="min-w-0 flex-1 break-words">
        <span className={cn('font-semibold', item.got && 'text-fg-2 line-through decoration-fg-3')}>
          {item.name}
        </span>{' '}
        <span className="ml-1 text-[13px] whitespace-nowrap text-fg-2">{item.amount}</span>
      </span>{' '}
      {first ? (
        <span className="flex shrink-0 items-center gap-[9px] text-[13px] whitespace-nowrap text-fg-2">
          <span className="block w-[30px]">
            <Plate look={plateOf(food, first)} />
          </span>
          <span>
            {first.day > addDays(today, 1) ? `${capital(weekdayShort(first.day)).slice(0, 3)}, ` : null}
            {mealName(first)}
            {others.length ? ` e mais ${others.length}` : null}
          </span>
        </span>
      ) : null}
    </button>
  )
}

/** O alimento da tabela por trás de um item da lista, para a cor do anel. */
const foodOf = (slot: Slot, item: ShopItem, { book }: ReadyFood) =>
  slot.dish?.items.find((i) => book.buyName(i) === item.name)?.food ?? null

/** O que é de amanhã e está no congelador. */
function ColdRow({
  slot,
  actions,
  today,
  byDay,
}: {
  slot: Slot
  actions: FoodActions
  today: string
  byDay: boolean
}) {
  const done = Boolean(slot.entry?.thawed_at)
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => actions.setThawed(slot, !done)}
        className={ROW}
      >
        <Ring on={done} ring="border-food-cold" fill="bg-food-cold">
          <span className="text-food-cold">
            <IconCold size={13} />
          </span>
        </Ring>
        <span className="min-w-0 flex-1 break-words">
          <span className={cn('font-semibold', done && 'text-fg-2')}>
            {done ? 'Tirado' : 'Tirar'} do congelador
          </span>{' '}
          <span className="ml-1 text-[13px] text-fg-2">{slot.name}</span>
        </span>{' '}
        <span className="shrink-0 text-[13px] whitespace-nowrap text-fg-2">
          {byDay ? mealName(slot) : mealOn(slot, today)}
        </span>
      </button>
    </li>
  )
}

function ItemToggle({
  item,
  onToggle,
  size = 22,
  children,
}: {
  item: ShopItem
  onToggle: () => void
  size?: number
  children?: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={item.got}
      onClick={onToggle}
      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left text-fg-1 focus-visible:shadow-focus"
    >
      <Tick on={item.got} size={size} />
      <span
        className={cn('min-w-0 flex-1 text-ui font-medium break-words', item.got && 'text-fg-3 line-through')}
      >
        {item.name}
      </span>
      {children}
    </button>
  )
}

/** A lista inteira, por corredor, para usar dentro do mercado. */
export function ShoppingSheet({ food, actions, view, onClose }: Props & { onClose: () => void }) {
  const { start, list } = view
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(!list.length)
  const [editing, setEditing] = useState<string | null>(null)
  const got = list.filter((i) => i.got).length
  const groups = byAisle(list)
  const always = basics(food.data.groceries)
  const { today } = food.clock

  function add(event: FormEvent) {
    event.preventDefault()
    actions.addItem(start, text)
    setText('')
  }

  return (
    <Sheet open onClose={onClose} label="No mercado">
      <div className={cn(SHEET, 'max-md:rounded-none')}>
        <SheetTop onClose={onClose}>
          <h2 className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em]">
            No mercado
          </h2>
        </SheetTop>
        <div className="flex items-center gap-3">
          <p className="m-0 flex-1 text-caption text-fg-2">
            Semana de {weekTitle(start).days} de {weekTitle(start).month}. O que você marca vale para ela.
          </p>
          <Button variant="glass" size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <IconPlus size={14} />
            Item
          </Button>
        </div>
        {adding ? (
          <form onSubmit={add} className="flex items-end gap-2">
            <Input
              label="Acrescentar à lista"
              placeholder="papel toalha"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={80}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" disabled={!text.trim()}>
              Pôr
            </Button>
          </form>
        ) : null}
        {list.length ? (
          <>
            <div className="flex flex-col gap-2 rounded-card border border-line bg-field p-4">
              <Big size={30} of={`de ${list.length} no carrinho`}>
                {got}
              </Big>
              <Bar got={got} total={list.length} />
            </div>
            <div className="flex flex-col gap-4">
              {groups.map(({ aisle, items }) => (
                <section key={aisle} aria-label={aisle} className="flex flex-col">
                  <h3 className="m-0 flex justify-between pb-1 eyebrow">
                    <span>{aisle}</span>
                    <span className="tabular">{items.length}</span>
                  </h3>
                  <ul className="m-0 list-none p-0">
                    {items.map((item) => (
                      <li key={item.key} className="flex flex-col border-t border-divider first:border-t-0">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <ItemToggle
                              item={item}
                              size={28}
                              onToggle={() => actions.setGot(start, item, !item.got)}
                            >
                              <span className="text-caption text-fg-3 tabular">{item.amount}</span>
                            </ItemToggle>
                          </div>
                          <Button
                            variant="text"
                            size="sm"
                            className="px-2"
                            aria-label={`Opções de ${item.name}`}
                            aria-expanded={editing === item.key}
                            onClick={() => setEditing(editing === item.key ? null : item.key)}
                          >
                            •••
                          </Button>
                        </div>
                        {editing === item.key ? (
                          <div className="flex flex-col gap-3 pb-4 pl-10">
                            <p className="m-0 text-caption text-fg-3">
                              {item.day
                                ? `${capital(forDay(item.day, today))}: ${listText(item.uses)}.`
                                : 'Você acrescentou à mão.'}
                            </p>
                            <Select
                              label="Corredor"
                              value={item.aisle}
                              onChange={(e) => actions.setAisle(item, e.target.value)}
                            >
                              {AISLES.map((a) => (
                                <option key={a}>{a}</option>
                              ))}
                            </Select>
                            <div className="flex flex-wrap gap-2">
                              {item.day ? (
                                <Button
                                  variant="glass"
                                  size="sm"
                                  onClick={() => actions.setAlways(item, true)}
                                >
                                  Sempre tenho
                                </Button>
                              ) : (
                                <Button
                                  variant="glass"
                                  size="sm"
                                  onClick={() => actions.removeItem(start, item)}
                                >
                                  Tirar da lista
                                </Button>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            tone="accent"
            title="Lista vazia"
            description="Ponha no plano pratos com ingredientes, ou acrescente um item aqui."
          />
        )}
        {always.length ? (
          <section aria-label="Sempre tenho" className="flex flex-col gap-2 border-t border-divider pt-4">
            <h3 className="m-0 eyebrow">Sempre tenho</h3>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {always.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center gap-2 rounded-full border border-line-field bg-field py-1.5 pr-2 pl-3 text-caption"
                >
                  {item.name}
                  <TextButton
                    aria-label={`${item.name} acabou: volta para a lista`}
                    onClick={() => actions.setAlways(item, false)}
                  >
                    <IconClose size={12} />
                  </TextButton>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Sheet>
  )
}
