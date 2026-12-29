import { describe, expect, it } from 'vitest'

import { createBook } from './book'
import { countDish, countEntry, countItems, frozen } from './count'
import { insights } from './insights'
import {
  average,
  type Clock,
  dayCount,
  dishTimes,
  entryOf,
  type FoodData,
  isOpen,
  nextSlot,
  rankDishes,
  slotsOf,
  weekDays,
  weekOf,
  weekTally,
} from './logic'
import { readFoods, toIngredient } from './phrase'
import { basics, byAisle, groceryKey, missingFor, pantryOf, shoppingList } from './shopping'
import { copyLastWeek, suggestWeek } from './suggest'
import { type Dish, type Entry, type Grocery, type Meal } from './types'

const book = createBook([])
const items = (text: string) => readFoods(text, book).map(toIngredient)
const base = { user_id: 'u', deleted_at: null, created_at: '2026-10-01T12:00:00Z', updated_at: '' }
const meal = (id: string, at_time: string, position: number, patch: Partial<Meal> = {}): Meal => ({
  ...base,
  id,
  name: { c: 'Café', a: 'Almoço', j: 'Jantar' }[id] ?? id,
  at_time,
  position,
  icon: 'prato',
  hidden: false,
  ...patch,
})
const dish = (id: string, name: string, text: string, patch: Partial<Dish> = {}): Dish => ({
  ...base,
  id,
  name,
  items: items(text),
  servings: 1,
  prep_minutes: null,
  freezer: false,
  ...patch,
})
let serial = 0
const entry = (day: string, meal_id: string, patch: Partial<Entry> = {}): Entry => ({
  ...base,
  id: `e${(serial += 1)}`,
  day,
  meal_id,
  place: 'home',
  dish_id: null,
  name: 'Algo',
  items: null,
  portions: 1,
  eaten_at: null,
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  partial: false,
  thawed_at: null,
  ...patch,
})
const grocery = (name: string, patch: Partial<Grocery> = {}): Grocery => ({
  ...base,
  id: `g${(serial += 1)}`,
  week: null,
  key: groceryKey(name),
  name,
  amount: null,
  section: null,
  got: true,
  manual: false,
  ...patch,
})
const MEALS = [meal('c', '07:30', 1), meal('a', '12:30', 2), meal('j', '20:00', 3)]
const OMELETE = dish('d1', 'Omelete', '3 ovos, 2 fatias de queijo minas, sal')
const SOPA = dish('d2', 'Sopa', '2 batatas, 1 cenoura, 1 colher de sopa de azeite', { servings: 2 })
const data = (patch: Partial<FoodData> = {}): FoodData => ({
  meals: MEALS,
  dishes: [OMELETE, SOPA],
  entries: [],
  own: [],
  groceries: [],
  ...patch,
})
// Terça, 22 de dezembro, 17h.
const CLOCK: Clock = { today: '2026-12-22', time: '17:00' }
const ate = { eaten_at: '2026-12-22T10:00:00Z' }
const dayOf = (iso: string) => iso.slice(0, 10)

describe('a conta', () => {
  it('soma os ingredientes, divide pelas porções e ignora tempero', () => {
    // 135 g de ovo cozido + 90 g de queijo minas.
    const eggs = countItems(OMELETE.items, book)
    expect(eggs?.missing).toBe(0)
    expect(Math.round(eggs?.nums[0] ?? 0)).toBe(Math.round(1.35 * 146 + 0.9 * 264))
    const soup = countItems(SOPA.items, book)?.nums[0] ?? 0
    expect(countDish(SOPA, book)?.nums[0]).toBeCloseTo(soup / 2)
    expect(countDish(SOPA, book, 2)?.nums[0]).toBeCloseTo(soup)
  })

  it('sem quantidade é "sem conta", nunca zero; faltando parte, é um mínimo', () => {
    expect(countItems(items('arroz, feijão'), book)).toBeNull()
    expect(countItems([], book)).toBeNull()
    expect(countItems(items('sal, água'), book)).toBeNull()
    expect(countItems(items('100 g de arroz, molho da casa'), book)).toEqual({
      nums: [128, 2.5, 28.1, 0.2],
      missing: 1,
    })
    // O leite integral não tem calorias na tabela.
    expect(countItems(items('200 ml de leite'), book)).toBeNull()
  })

  it('depois de comer vale o que foi guardado, mesmo que o prato mude', () => {
    const planned = entry('2026-12-22', 'j', { dish_id: 'd1', portions: 2 })
    const count = countEntry(planned, OMELETE, book)
    expect(count?.nums[0]).toBeCloseTo((countDish(OMELETE, book)?.nums[0] ?? 0) * 2)
    const eaten = { ...planned, ...ate, ...frozen(count) }
    expect(countEntry(eaten, SOPA, book)?.nums[0]).toBeCloseTo(count?.nums[0] ?? 0, 0)
    expect(countEntry(entry('2026-12-22', 'a', ate), null, book)).toBeNull()
    expect(frozen(null)).toMatchObject({ kcal: null, partial: false })
  })
})

describe('o dia e a semana', () => {
  it('a semana começa no dia escolhido no perfil', () => {
    expect(weekOf('2026-12-22', 1)).toBe('2026-12-21')
    expect(weekOf('2026-12-22', 0)).toBe('2026-12-20')
    expect(weekDays('2026-12-28').at(-1)).toBe('2027-01-03')
  })

  it('situação de cada refeição: feita, atrasada, próxima, no plano e vazia', () => {
    const d = data({
      entries: [entry('2026-12-22', 'c', ate), entry('2026-12-22', 'a'), entry('2026-12-23', 'c')],
    })
    expect(slotsOf(d, '2026-12-22', CLOCK).map((s) => s.status)).toEqual(['done', 'late', 'next'])
    expect(slotsOf(d, '2026-12-23', CLOCK).map((s) => s.status)).toEqual(['planned', 'empty', 'empty'])
    expect(slotsOf(d, '2026-12-21', CLOCK).map((s) => s.status)).toEqual(['empty', 'empty', 'empty'])
  })

  it('a próxima refeição espera duas horas e depois passa para amanhã', () => {
    const at = (time: string) => nextSlot(data(), { today: '2026-12-22', time })
    expect(at('06:00')?.meal.id).toBe('c')
    expect(at('09:30')?.meal.id).toBe('c')
    expect(at('09:31')?.meal.id).toBe('a')
    expect(at('22:01')).toMatchObject({ day: '2026-12-23', meal: { id: 'c' } })
  })

  it('refeição desligada some do plano; duas iguais viram uma, com a comida na frente', () => {
    const hidden = data({ meals: [...MEALS, meal('ceia', '22:30', 4, { hidden: true })] })
    expect(slotsOf(hidden, '2026-12-22', CLOCK)).toHaveLength(3)
    const older = entry('2026-12-22', 'a', { ...ate, name: 'Comi' })
    const newer = entry('2026-12-22', 'a', { created_at: '2026-12-01T00:00:00Z', name: 'Planejei' })
    expect(entryOf([newer, older], '2026-12-22', 'a')?.name).toBe('Comi')
    expect(entryOf([{ ...older, eaten_at: null }, newer], '2026-12-22', 'a')?.name).toBe('Planejei')
    expect(entryOf([{ ...older, deleted_at: 'x' }], '2026-12-22', 'a')).toBeNull()
  })

  it('só refeição vazia, de agora em diante, pode ganhar plano', () => {
    const [breakfast, , dinner] = slotsOf(data(), '2026-12-22', CLOCK)
    expect(breakfast && isOpen(breakfast, CLOCK)).toBe(false)
    expect(dinner && isOpen(dinner, CLOCK)).toBe(true)
  })

  it('o dia soma o que foi comido e o que o plano ainda traz', () => {
    const d = data({
      entries: [
        entry('2026-12-22', 'c', { ...ate, kcal: 400, protein: 20, carbs: 40, fat: 10 }),
        entry('2026-12-22', 'a', ate),
        entry('2026-12-22', 'j', { dish_id: 'd2' }),
      ],
    })
    const today = dayCount(d, '2026-12-22', CLOCK, book, dayOf)
    expect(today.eaten).toEqual([400, 20, 40, 10])
    expect(today.ahead[0]).toBeCloseTo(countDish(SOPA, book)?.nums[0] ?? -1)
    expect(today).toMatchObject({ uncounted: 1, complete: false })
  })

  it('só dia com todas as refeições contadas entra na média; pular conta zero', () => {
    const full = (day: string, kcal: number) => [
      entry(day, 'c', { ...ate, kcal }),
      entry(day, 'a', { ...ate, kcal }),
      entry(day, 'j', { ...ate, kcal: 0, place: 'skipped', name: 'Não comi' }),
    ]
    const d = data({
      entries: [
        ...full('2026-12-20', 1000),
        ...full('2026-12-19', 900),
        // Falta contar o almoço.
        entry('2026-12-21', 'c', { ...ate, kcal: 300 }),
        entry('2026-12-21', 'a', ate),
        entry('2026-12-21', 'j', { ...ate, kcal: 300 }),
      ],
    })
    const days = ['2026-12-19', '2026-12-20', '2026-12-21'].map((day) => dayCount(d, day, CLOCK, book, dayOf))
    expect(days.map((x) => x.complete)).toEqual([true, true, false])
    expect(average(days)).toEqual({ days: 2, kcal: 1900 })
    expect(average([])).toEqual({ days: 0, kcal: 0 })
  })

  it('refeição criada depois não estraga os dias antigos; desligada continua contando', () => {
    const late = meal('ceia', '22:30', 4, { created_at: '2026-12-22T00:00:00Z' })
    const entries = ['c', 'a', 'j'].map((m) => entry('2026-12-20', m, { ...ate, kcal: 500 }))
    expect(
      dayCount(data({ meals: [...MEALS, late], entries }), '2026-12-20', CLOCK, book, dayOf).complete,
    ).toBe(true)
    const off = { ...late, hidden: true }
    const extra = [...entries, entry('2026-12-20', 'ceia', { ...ate, kcal: 100 })]
    expect(
      dayCount(data({ meals: [...MEALS, off], entries: extra }), '2026-12-20', CLOCK, book, dayOf).eaten[0],
    ).toBe(1600)
  })

  it('divide a semana e conta casa e fora sem as puladas', () => {
    const entries = [
      entry('2026-12-21', 'c', ate),
      entry('2026-12-21', 'a', { ...ate, place: 'out' }),
      entry('2026-12-21', 'j', { ...ate, place: 'skipped' }),
      entry('2026-12-22', 'j', { place: 'leftover' }),
      entry('2026-12-24', 'j', { place: 'out' }),
    ]
    const slots = weekDays('2026-12-21').flatMap((day) => slotsOf(data({ entries }), day, CLOCK))
    expect(weekTally(slots)).toEqual({ total: 21, written: 5, home: 2, out: 2 })
  })

  it('pratos: os que mais se repetiram nos últimos 30 dias primeiro', () => {
    const times = dishTimes(
      [
        entry('2026-12-20', 'j', { ...ate, dish_id: 'd2' }),
        entry('2026-12-10', 'j', { ...ate, dish_id: 'd2' }),
        entry('2026-10-10', 'j', { ...ate, dish_id: 'd1' }),
        entry('2026-12-21', 'j', { dish_id: 'd1' }),
      ],
      '2026-12-22',
    )
    expect([...times]).toEqual([['d2', 2]])
    expect(rankDishes([OMELETE, SOPA], times).map((d) => d.id)).toEqual(['d2', 'd1'])
  })
})

describe('a lista de compras', () => {
  const week = '2026-12-21'
  const build = (d: FoodData) =>
    shoppingList(
      d,
      weekDays(week).flatMap((day) => slotsOf(d, day, CLOCK)),
      { week, today: CLOCK.today, pantry: pantryOf(d.groceries), book },
    )
  const planned = [
    entry('2026-12-21', 'j', { dish_id: 'd2' }),
    entry('2026-12-22', 'j', { dish_id: 'd1' }),
    entry('2026-12-23', 'j', { dish_id: 'd2' }),
    entry('2026-12-24', 'j', { dish_id: 'd2', portions: 2 }),
    entry('2026-12-25', 'j', { dish_id: 'd1', place: 'leftover' }),
  ]

  it('junta os ingredientes do que ainda vai ser feito, no primeiro dia em que faltam', () => {
    const list = build(data({ entries: planned }))
    expect(list.map((i) => [i.name, i.amount, i.day])).toEqual([
      ['Ovos', '3', '2026-12-22'],
      ['Queijo minas', '90 g', '2026-12-22'],
      ['Sal', '', '2026-12-22'],
      // Meia receita na quarta e uma inteira na quinta.
      ['Batata', '3', '2026-12-23'],
      ['Cenoura', '2', '2026-12-23'],
      ['Azeite', '12 g', '2026-12-23'],
    ])
  })

  it('"sempre tenho" sai da lista; o marcado vale só para a semana', () => {
    const groceries = [
      grocery('Azeite'),
      grocery('Sal'),
      grocery('Ovos', { week }),
      grocery('Batata', { week: '2026-12-14' }),
      grocery('Queijo minas', { week, got: false }),
    ]
    const list = build(data({ entries: planned, groceries }))
    expect(list.map((i) => i.name)).toEqual(['Ovos', 'Queijo minas', 'Batata', 'Cenoura'])
    expect(list.filter((i) => i.got).map((i) => i.name)).toEqual(['Ovos'])
    const pantry = pantryOf(groceries)
    expect(missingFor(OMELETE, week, pantry, book)).toEqual(['Queijo minas'])
    expect(missingFor(SOPA, week, pantry, book)).toEqual(['Batata', 'Cenoura'])
    expect(basics(groceries).map((b) => b.name)).toEqual(['Azeite', 'Sal'])
  })

  it('separa por corredor; o que a pessoa mudou vale; o que se acrescenta entra', () => {
    const groceries = [
      grocery('papel toalha', { week, manual: true, got: false, amount: '2 rolos' }),
      grocery('Ovos', { got: false, section: 'Hortifruti' }),
    ]
    const groups = byAisle(build(data({ entries: planned, groceries })))
    expect(groups.map((g) => [g.aisle, g.items.map((i) => i.name)])).toEqual([
      ['Hortifruti', ['Batata', 'Cenoura', 'Ovos']],
      ['Frios e carnes', ['Queijo minas']],
      ['Mercearia', ['Azeite', 'Sal']],
      ['Casa e limpeza', ['Papel toalha']],
    ])
    expect(groups[3]?.items[0]?.amount).toBe('2 rolos')
  })
})

describe('sugestões e avisos', () => {
  const week = weekDays('2026-12-21')
  const run = (d: FoodData) =>
    suggestWeek({
      data: d,
      slots: week.flatMap((day) => slotsOf(d, day, CLOCK)),
      clock: CLOCK,
      weekStart: 1,
      pantry: pantryOf(d.groceries),
      book,
    })

  it('só sugere prato já comido naquela refeição, com o motivo', () => {
    const entries = [
      entry('2026-12-04', 'j', { ...ate, dish_id: 'd2' }),
      entry('2026-12-11', 'j', { ...ate, dish_id: 'd2' }),
      entry('2026-12-21', 'j', { ...ate, dish_id: 'd1' }),
      entry('2026-12-20', 'c', { ...ate, dish_id: 'd1' }),
    ]
    const list = run(data({ entries }))
    const friday = list.find((s) => s.slot.day === '2026-12-25' && s.slot.meal.id === 'j')
    expect(friday?.choices[0]).toEqual({ dish: SOPA, why: 'repete às sextas' })
    const breakfasts = list.filter((s) => s.slot.meal.id === 'c')
    expect(breakfasts.every((s) => s.choices.every((c) => c.dish.id === 'd1'))).toBe(true)
    // Nada para hoje cedo: já passou.
    expect(list.some((s) => s.slot.day === '2026-12-22' && s.slot.meal.id !== 'j')).toBe(false)
    // Sem histórico no almoço, vale qualquer prato, sem repetir no mesmo dia.
    expect(list.filter((s) => s.slot.meal.id === 'a')).not.toHaveLength(0)
  })

  it('sem prato, não há sugestão', () => {
    expect(run(data({ dishes: [] }))).toEqual([])
  })

  it('copiar a semana passada só enche o que está vazio e pula o que foi fora', () => {
    const entries = [
      entry('2026-12-16', 'j', { ...ate, dish_id: 'd2' }),
      entry('2026-12-17', 'j', { ...ate, place: 'out' }),
      entry('2026-12-18', 'j', { ...ate, dish_id: 'd1' }),
      entry('2026-12-25', 'j', { dish_id: 'd2' }),
      entry('2026-12-19', 'j', { ...ate, dish_id: 'apagado' }),
    ]
    const d = data({ entries })
    const slots = week.flatMap((day) => slotsOf(d, day, CLOCK))
    expect(copyLastWeek(d, slots, CLOCK).map((c) => [c.slot.day, c.from.dish_id])).toEqual([
      ['2026-12-23', 'd2'],
    ])
  })

  it('"Vale olhar" traz o congelador, a falta de amanhã, o que não foi marcado e o que não tem plano', () => {
    const frozenDish = dish('d3', 'Lasanha', '300 g de massa de lasanha', { freezer: true })
    const d = data({
      dishes: [OMELETE, frozenDish],
      entries: [entry('2026-12-21', 'a'), entry('2026-12-23', 'a', { dish_id: 'd3' })],
    })
    const slots = week.flatMap((day) => slotsOf(d, day, CLOCK))
    const shopping = shoppingList(d, slots, {
      week: '2026-12-21',
      today: CLOCK.today,
      pantry: pantryOf([]),
      book,
    })
    const soon = slots.filter((s) => ['2026-12-22', '2026-12-23'].includes(s.day))
    const list = insights({ slots, soon, shopping, ready: null, clock: CLOCK })
    expect(list.map((i) => [i.text, i.detail, i.action?.label])).toEqual([
      ['Tire do congelador: Lasanha', 'Almoço de amanhã', 'Feito'],
      ['Falta 1 item para amanhã', 'Lasanha', 'Ver lista'],
      ['1 refeição do plano sem marcar', 'segunda', 'Comi tudo'],
      ['15 refeições sem plano', '6 dias desta semana', 'Preencher'],
    ])
  })
})
