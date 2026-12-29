import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import {
  Button,
  EmptyState,
  ErrorState,
  IconPlus,
  IconSettings,
  isCalm,
  Pane,
  Skeleton,
  toast,
} from '@/components/ui'
import { addDays, daysBetween } from '@/lib/dates'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { HISTORY_DAYS } from '../api'
import { countDish } from '../count'
import { type FoodActions, type ReadyFood, useFood, useFoodActions, weekView } from '../hooks'
import { count, macroText, mealOn } from '../labels'
import { activeMeals, alive, dishTimes, isOpen, nextSlot, type Slot, slotsOf, weekOf } from '../logic'
import { dishPlate, plateOf } from '../readiness'
import { DishesPane, DishesSheet, FirstDish } from './Dishes'
import { DishForm } from './DishForm'
import { type FoodDrag } from './drag'
import { DishSheet, SlotSheet } from './MealDetail'
import { MealsForm } from './MealsForm'
import { OutSheet } from './OutSheet'
import { Plate, PlateDefs } from './Plate'
import { Shopping, ShoppingSheet } from './Shopping'
import { SwapSheet } from './SwapSheet'
import { Today } from './Today'
import { Week } from './Week'

const PANELS = ['refeicao', 'trocar', 'comi', 'prato', 'editar', 'compras', 'refeicoes'] as const
type Panel = (typeof PANELS)[number]
type Open = (panel: Panel, value?: string, extra?: Record<string, string>) => void

const slotParam = (slot: Slot) => `${slot.day}_${slot.meal.id}`

/** A refeição do endereço: "2026-12-26_<id>". Pode ser de outra semana. */
function slotAt(food: ReadyFood, text: string | null) {
  const [day = '', meal] = (text ?? '').split('_')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined
  return slotsOf(food.data, day, food.clock).find((s) => s.meal.id === meal)
}

/** Alimentação: o prato de agora, a semana em bandejas e as compras que saem dela. */
export function FoodPage() {
  const food = useFood()
  const actions = useFoodActions(food)
  const [params, setParams] = useSearchParams()
  const { ready, isError, online, book, data } = food
  const loaded: ReadyFood | null = ready && book ? { ...food, book } : null
  const first = !alive(data.dishes).length && !alive(data.entries).length
  const goTo = (panel: Panel, value: string) => setParams({ [panel]: value })
  return (
    <>
      <PlateDefs />
      <header className="flex min-h-[46px] flex-wrap items-center gap-x-2 gap-y-2.5 pt-1.5 md:gap-x-3 md:px-1">
        <h1 className="m-0 flex-1 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] max-md:text-[24px] max-[23.375rem]:basis-full md:text-[36px]">
          Alimentação
        </h1>
        {loaded ? (
          <>
            <Button variant="icon" aria-label="Refeições e meta" onClick={() => goTo('refeicoes', '1')}>
              <IconSettings />
            </Button>
            {first ? null : (
              <Button
                variant="glass"
                className="max-[23.375rem]:flex-1"
                onClick={() => goTo('prato', 'novo')}
              >
                <IconPlus size={16} />
                Novo prato
              </Button>
            )}
          </>
        ) : null}
      </header>
      {loaded ? (
        <Loaded {...{ food: loaded, actions, params, setParams, first }} />
      ) : isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar as refeições"
            description="Confira a conexão e tente de novo. O que você já marcou está salvo."
            onRetry={food.refetch}
          />
        </Pane>
      ) : online ? (
        <Loading />
      ) : (
        <Pane>
          <EmptyState
            tone="neutral"
            title="Falta abrir uma vez com internet"
            description="Depois da primeira vez, o plano, a lista e a tabela de alimentos funcionam sem conexão."
          />
        </Pane>
      )}
    </>
  )
}

const Loading = () => (
  <div role="status" aria-busy="true" aria-label="Carregando as refeições" className="grid gap-3.5 md:gap-5">
    <Pane className="gap-5!">
      <Skeleton className="h-[52px] max-w-[420px] rounded-[18px]!" />
      <Skeleton className="h-[104px] rounded-[26px]!" />
      <div className="grid items-center gap-6 md:grid-cols-[270px_minmax(0,1fr)]">
        <Skeleton className="mx-auto aspect-square w-full max-w-[250px] rounded-full!" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 max-w-[300px] rounded-[12px]!" />
          <Skeleton className="h-5 max-w-[220px] rounded-[10px]!" />
          <Skeleton className="h-[60px] max-w-[330px] rounded-full!" />
        </div>
      </div>
    </Pane>
    <Pane className="gap-2.5!">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-[62px] rounded-[20px]!" />
      ))}
    </Pane>
  </div>
)

function Loaded({
  food,
  actions,
  params,
  setParams,
  first,
}: {
  food: ReadyFood
  actions: FoodActions
  params: URLSearchParams
  setParams: ReturnType<typeof useSearchParams>[1]
  /** Nenhum prato e nenhuma refeição escrita ainda. */
  first: boolean
}) {
  const { data, clock, weekStart } = food
  const phone = !useMediaQuery('(min-width: 768px)')
  const { key: visit } = useLocation()
  /** undefined: ninguém escolheu ainda, vale a do endereço; nulo: a de agora. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [lit, setLit] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const current = weekOf(clock.today, weekStart)
  const asked = params.get('semana') ?? ''
  const inRange =
    /^\d{4}-\d{2}-\d{2}$/.test(asked) &&
    !Number.isNaN(Date.parse(asked)) &&
    Math.abs(daysBetween(asked, clock.today)) < HISTORY_DAYS - 7
  const start = inRange ? weekOf(asked, weekStart) : current
  const filling = params.has('preencher')
  const view = weekView(food, start)

  const search = (week: string, extra: Record<string, string> = {}) => ({
    ...(week === current ? {} : { semana: week }),
    ...extra,
  })
  // A de hoje já está na mesa: o endereço dela escolhe o prato em vez de abrir um painel.
  const target = slotAt(food, params.get('refeicao'))
  const onTable = target?.day === clock.today && !isOpen(target, clock)
  const pick = picked === undefined ? (onTable ? target.meal.id : null) : picked
  const asks = PANELS.find((key) => params.has(key))
  const panel = asks === 'refeicao' && onTable ? undefined : asks

  const open: Open = (key, value = '1', extra = {}) =>
    setParams(search(start, { ...(filling ? { preencher: '1' } : {}), [key]: value, ...extra }), {
      replace: Boolean(panel),
    })
  const close = () => setParams(search(start, filling ? { preencher: '1' } : {}), { replace: true })

  /** O que chega em casa entra no prato: a animação dura um instante e não se repete. */
  function have(week: string, item: { key: string; name: string }, got: boolean) {
    actions.setGot(week, item, got)
    window.clearTimeout(timer.current)
    setFresh(got ? item.key : null)
    timer.current = window.setTimeout(() => setFresh(null), 900)
  }
  function openSlot(slot: Slot) {
    if (slot.day !== clock.today || isOpen(slot, clock)) {
      open(isOpen(slot, clock) ? 'trocar' : 'refeicao', slotParam(slot))
      return
    }
    setPicked(slot.meal.id)
    document
      .getElementById('mesa')
      ?.scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' })
    requestAnimationFrame(() => document.getElementById('mesa-titulo')?.focus({ preventScroll: true }))
  }

  const goals = () => open('refeicoes')
  const panels = panel ? (
    <Panels
      // Cada ida a um painel é uma abertura nova: fechar e abrir o mesmo, rápido, não reaproveita o fechado.
      key={`${panel}:${params.get(panel)}:${visit}`}
      {...{ panel, params, food, actions, start, open, close, have }}
    />
  ) : null
  if (!activeMeals(data.meals).length)
    return (
      <>
        <Pane>
          <EmptyState
            tone="accent"
            title="Nenhuma refeição no seu dia"
            description="Todas estão escondidas. Ligue uma ou crie a sua para começar o plano."
            actions={<Button onClick={goals}>Escolher refeições</Button>}
          />
        </Pane>
        {panels}
      </>
    )
  if (first) {
    const next = nextSlot(data, clock)
    return (
      <>
        <FirstDish {...{ food, actions }} onMeal={() => next && open('trocar', slotParam(next))} />
        {panels}
      </>
    )
  }

  // A lista de uma semana que já passou não serve mais: vale a desta.
  const shop = start < current ? weekView(food, current) : view
  return (
    <>
      <Dnd {...{ food, actions }}>
        <div className="grid gap-3.5 md:gap-5 min-[77.5rem]:grid-cols-12 min-[77.5rem]:*:col-span-12">
          <Today
            {...{ food, actions, pick, fresh }}
            today={slotsOf(data, clock.today, clock)}
            onPick={setPicked}
            onHave={have}
            onSwap={(slot) => open('trocar', slotParam(slot))}
            onOut={(slot) => open('comi', slotParam(slot))}
            onGoals={goals}
          />
          <Week
            {...{ food, actions, view, current, phone, filling, lit, fresh }}
            onFill={(on) => setParams(search(start, on ? { preencher: '1' } : {}), { replace: true })}
            onWeek={(week) => setParams(search(week))}
            onOpen={openSlot}
            onNew={() => open('prato', 'novo')}
          />
          <Shopping
            key={`compras-${shop.start}`}
            {...{ food, actions, current }}
            view={shop}
            onHave={(item, got) => have(shop.start, item, got)}
            onLit={setLit}
            onMarket={() => open('compras')}
            className="min-[77.5rem]:col-span-5!"
          />
          <DishesPane
            {...{ food, phone }}
            onOpen={(dish) => open('prato', dish.id)}
            onNew={() => open('prato', 'novo')}
            onAll={() => open('prato', 'todos')}
            className="min-[77.5rem]:col-span-7!"
          />
        </div>
      </Dnd>
      {panels}
    </>
  )
}

/** O aviso com "Desfazer" já conta o que aconteceu; a biblioteca falaria em inglês. */
const SILENT = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
}

/** Arrastar um prato para um dia, ou uma refeição para outro lugar. No teclado, a refeição abre o painel. */
function Dnd({ food, actions, children }: { food: ReadyFood; actions: FoodActions; children: ReactNode }) {
  const [dragging, setDragging] = useState<FoodDrag | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  )
  const dish =
    dragging && 'dishId' in dragging
      ? alive(food.data.dishes).find((d) => d.id === dragging.dishId)
      : undefined
  function drop({ over }: DragEndEvent) {
    const what = dragging
    setDragging(null)
    const to = (over?.data.current as { slot?: Slot } | undefined)?.slot
    if (!what || !to) return
    if (to.status === 'done') {
      toast({ message: 'Essa refeição já foi marcada', detail: to.name })
      return
    }
    if ('slot' in what) {
      if (what.slot.day !== to.day || what.slot.meal.id !== to.meal.id) actions.move(what.slot, to)
      return
    }
    if (dish)
      actions.fill(
        [{ slot: to, what: { place: 'home', name: dish.name, dish } }],
        dish.name,
        mealOn(to, food.clock.today),
      )
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }: DragStartEvent) => setDragging(active.data.current as FoodDrag)}
      onDragEnd={drop}
      onDragCancel={() => setDragging(null)}
      accessibility={{ announcements: SILENT, screenReaderInstructions: { draggable: '' } }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <div className="mx-auto w-[74px] dish-shadow">
            <Plate
              look={
                'slot' in dragging
                  ? plateOf(food, dragging.slot)
                  : dish
                    ? dishPlate(food, dish)
                    : { kind: 'covered', slices: [], scale: 1 }
              }
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function Panels({
  panel,
  params,
  food,
  actions,
  start,
  open,
  close,
  have,
}: {
  panel: Panel
  params: URLSearchParams
  food: ReadyFood
  actions: FoodActions
  start: string
  open: Open
  close: () => void
  have: (week: string, item: { key: string; name: string }, got: boolean) => void
}) {
  const { data, clock, weekStart, book, showCounts } = food
  const value = params.get(panel) ?? ''
  const view = weekView(food, start)
  const shared = { food, actions, onClose: close }

  if (panel === 'compras') return <ShoppingSheet {...shared} view={view} />
  if (panel === 'refeicoes') return <MealsForm {...shared} />
  if (panel === 'prato' && value === 'todos')
    return (
      <DishesSheet
        food={food}
        onOpen={(dish) => open('prato', dish.id)}
        onNew={() => open('prato', 'novo')}
        onClose={close}
      />
    )
  if (panel === 'prato' || panel === 'editar') {
    const row = alive(data.dishes).find((d) => d.id === value) ?? null
    if (!row && value !== 'novo') return null
    const next =
      view.slots.find((s) => s.dish?.id === row?.id && s.status !== 'done' && s.day >= clock.today) ?? null
    if (row && panel === 'prato') {
      const times = dishTimes(data.entries, clock.today).get(row.id) ?? 0
      const counted = showCounts ? countDish(row, book) : null
      // A próxima vazia, a partir de amanhã se o dia de hoje já está cheio.
      const ahead = Array.from({ length: 7 }, (_, i) => addDays(clock.today, i))
      const week = weekOf(clock.today, weekStart)
      return (
        <DishSheet
          {...shared}
          dish={row}
          week={week}
          look={dishPlate(food, row, week)}
          counted={counted}
          macros={counted ? macroText(counted.nums) : ''}
          target={ahead.flatMap((day) => slotsOf(data, day, clock)).find((s) => isOpen(s, clock)) ?? null}
          times={`${count(times, 'vez', 'vezes')} no último mês${next ? `, a próxima é ${mealOn(next, clock.today)}` : ''}`}
          onHave={(item, got) => have(week, item, got)}
          onEdit={() => open('editar', row.id)}
        />
      )
    }
    const target = slotAt(food, params.get('para'))
    return (
      <DishForm
        {...shared}
        row={row}
        name={params.get('nome') ?? ''}
        ingredients={params.get('ingredientes') ?? ''}
        next={next}
        onSaved={(dish) => {
          if (target && target.status !== 'done')
            actions.fill(
              [{ slot: target, what: { place: 'home', name: dish.name, dish } }],
              dish.name,
              mealOn(target, clock.today),
            )
          close()
        }}
      />
    )
  }
  const slot = slotAt(food, value)
  if (!slot) return null
  const swap = () => open('trocar', value)
  const out = () => open('comi', value)
  if (panel === 'comi') return slot.day <= clock.today ? <OutSheet {...shared} slot={slot} /> : null
  if (panel === 'refeicao' && !isOpen(slot, clock))
    return (
      <SlotSheet
        {...shared}
        slot={slot}
        onSwap={swap}
        onOut={out}
        onHave={(item, got) => have(actions.weekOfDay(slot.day), item, got)}
      />
    )
  return (
    <SwapSheet
      {...shared}
      view={weekView(food, weekOf(slot.day, weekStart))}
      slot={slot}
      onNewDish={(name, ingredients) =>
        open('prato', 'novo', {
          nome: name,
          para: value,
          ...(ingredients ? { ingredientes: ingredients } : {}),
        })
      }
    />
  )
}
