import { type Session } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { useWorkspaceFilterStore } from '@/features/workspaces'
import { seedCalendar, wideScreen } from '@/test/calendar-fixtures'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const h = vi.hoisted(() => ({
  db: undefined as unknown as FakeDb,
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  auth: {
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      h.listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: async () => ({ error: null }),
  },
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))

type Row = Record<string, unknown>

const STAMP = '2026-12-01T00:00:00Z'
const base = { user_id: 'u1', deleted_at: null, created_at: STAMP, updated_at: STAMP }
const TODAY = '2026-12-23'

const line = (
  name: string,
  food: string | null,
  qty: number | null,
  unit: string | null,
  grams: number | null,
) => ({
  name,
  food,
  qty,
  unit,
  grams,
})

const push = (table: string, row: Row) => (h.db.tables[table] ??= []).push({ ...base, ...row })

function addDish(id: string, name: string, items: unknown[], patch: Row = {}) {
  push('food_dishes', { id, name, items, servings: 1, prep_minutes: null, freezer: false, ...patch })
}
function addEntry(day: string, meal: string, patch: Row) {
  push('food_entries', {
    id: `${day}-${meal}`,
    day,
    meal_id: meal,
    place: 'home',
    dish_id: null,
    name: 'Refeição',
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
}
const setGoal = () => {
  const profile = h.db.tables.profiles?.[0] as { preferences: Row }
  profile.preferences.food_goal = { kcal: 2000, protein: 120, carbs: 220, fat: 60 }
}

/** Itens do rótulo têm números redondos: a conta do teste se faz de cabeça. */
function seedFood() {
  const meals: Array<[string, string, string, string]> = [
    ['cafe', 'Café', '07:30', 'cafe'],
    ['almoco', 'Almoço', '12:30', 'prato'],
    ['lanche', 'Lanche', '16:00', 'fruta'],
    ['jantar', 'Jantar', '20:00', 'lua'],
  ]
  meals.forEach(([id, name, at_time, icon], position) =>
    push('food_meals', { id, name, at_time, icon, position, hidden: false }),
  )
  push('food_items', {
    id: 'granola',
    name: 'Granola',
    portion_g: 40,
    kcal: 160,
    protein: 4,
    carbs: 28,
    fat: 4,
  })
  push('food_items', {
    id: 'mussarela',
    name: 'Mussarela',
    portion_g: 30,
    kcal: 90,
    protein: 6,
    carbs: 0,
    fat: 7,
  })
  addDish('d1', 'Granola da casa', [line('Granola', 'own:granola', 80, 'g', 80)], { prep_minutes: 5 })
  addDish('d2', 'Queijo quente', [line('Mussarela', 'own:mussarela', 60, 'g', 60)], {
    prep_minutes: 10,
    freezer: true,
  })
}

const entries = () => (h.db.tables.food_entries ?? []).filter((e) => !e.deleted_at)
const entry = (day: string, meal: string) => entries().find((e) => e.day === day && e.meal_id === meal)
const groceries = () => (h.db.tables.food_groceries ?? []).filter((g) => !g.deleted_at)

function open(path: string) {
  const app = renderApp(path)
  act(() => h.listener?.('INITIAL_SESSION', { user: { id: 'u1', email: 'ana@exemplo.test' } } as Session))
  return app
}

/** O teclado faz o mesmo que deslizar. */
async function slide(user: ReturnType<typeof userEvent.setup>, table: HTMLElement) {
  within(table).getByRole('button', { name: 'Deslize quando comer' }).focus()
  await user.keyboard('{Enter}')
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
  // Quarta, 23 dez 2026, 19h30 em São Paulo: a próxima refeição é o jantar.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T22:30:00Z'))
  localStorage.clear()
  useWorkspaceFilterStore.setState({ filter: 'all' })
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  seedCalendar(h.db)
  seedFood()
  h.db.rpc.merge_profile_preferences = ({ patch }) => {
    const profile = h.db.tables.profiles?.[0] as { preferences: Row }
    profile.preferences = { ...profile.preferences, ...(patch as Row) }
    return profile
  }
})
afterEach(() => vi.useRealTimers())

describe('celular', () => {
  it('sem nada escrito, a mesa pede um plano, e o prato entra no toque', async () => {
    const user = userEvent.setup()
    open('/alimentacao')
    const table = await screen.findByRole('region', { name: 'Hoje' }, { timeout: 4000 })
    expect(within(table).getByRole('heading', { name: 'Ainda sem plano' })).toBeInTheDocument()
    await user.click(within(table).getByRole('button', { name: 'Escolher prato' }))

    const sheet = await screen.findByRole('dialog', { name: /^Jantar/ })
    await user.type(within(sheet).getByLabelText('Procurar um prato ou escrever o que vai ser'), 'grano')
    const mine = within(sheet).getByRole('region', { name: 'Seus pratos' })
    expect(within(mine).getAllByRole('button')).toHaveLength(1)
    await user.click(within(mine).getByRole('button', { name: /^Granola da casa.*320 kcal/ }))

    expect(await within(table).findByText('! Falta granola')).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Deslize quando comer' })).toBeInTheDocument()
    await waitFor(() =>
      expect(entry(TODAY, 'jantar')).toMatchObject({
        dish_id: 'd1',
        name: 'Granola da casa',
        eaten_at: null,
        kcal: null,
      }),
    )
  })

  it('comer guarda a conta do momento, soma no dia e volta atrás', async () => {
    const user = userEvent.setup()
    setGoal()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/alimentacao')
    const table = await screen.findByRole('region', { name: 'Hoje' })
    expect(table).toHaveTextContent('0 kcal hoje, de 2.000')
    expect(table).toHaveTextContent('o dia fecha em 320')
    await slide(user, table)

    await waitFor(() =>
      expect(entry(TODAY, 'jantar')).toMatchObject({ kcal: 320, protein: 8, carbs: 56, fat: 8 }),
    )
    expect(entry(TODAY, 'jantar')?.eaten_at).toBeTruthy()
    await waitFor(() => expect(table).toHaveTextContent('320 kcal hoje, de 2.000'))

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(entry(TODAY, 'jantar')).toMatchObject({ kcal: null, eaten_at: null }))
  })

  it('o ingrediente que chega entra no prato, e a lista de compras acompanha', async () => {
    const user = userEvent.setup()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/alimentacao')
    const table = await screen.findByRole('region', { name: 'Hoje' })
    const shop = screen.getByRole('region', { name: 'Compras' })
    expect(shop).toHaveTextContent('1 item falta até domingo')
    await user.click(within(table).getByRole('button', { name: /^Granola: ! Falta/ }))
    await waitFor(() => expect(within(table).queryByText('! Falta granola')).toBeNull())
    expect(shop).toHaveTextContent('tudo comprado')
    await waitFor(() => expect(groceries()).toMatchObject([{ week: '2026-12-21', got: true }]))
  })

  it('comer fora solta o prato e guarda o nome; em casa, o prato volta', async () => {
    const user = userEvent.setup()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa', portions: 1.5 })
    open(`/alimentacao?trocar=${TODAY}_jantar`)
    const sheet = await screen.findByRole('dialog', { name: /^Jantar/ })
    await user.click(within(sheet).getByRole('button', { name: 'Fora' }))
    // O banco não aceita um prato ligado a uma refeição de fora: ficam os alimentos, já na quantidade.
    await waitFor(() =>
      expect(entry(TODAY, 'jantar')).toMatchObject({
        place: 'out',
        dish_id: null,
        name: 'Granola da casa',
        portions: 1,
        items: [{ name: 'Granola', qty: 120, grams: 120 }],
      }),
    )
    await user.click(within(sheet).getByRole('button', { name: 'Em casa' }))
    await waitFor(() =>
      expect(entry(TODAY, 'jantar')).toMatchObject({ place: 'home', dish_id: 'd1', items: null }),
    )
  })

  it('comi fora: entende o que foi escrito e avisa do que ficou sem conta', async () => {
    const user = userEvent.setup()
    open(`/alimentacao?comi=${TODAY}_jantar`)
    const sheet = await screen.findByRole('dialog', { name: 'O que você comeu' })
    await user.type(within(sheet).getByLabelText('O que e quanto'), 'mussarela 60 g, xablau 1')
    const foods = within(sheet).getByRole('list', { name: 'Alimentos' })
    expect(foods).toHaveTextContent('180 kcal')
    expect(foods).toHaveTextContent('Qual alimento é?')
    expect(sheet).toHaveTextContent('O total é um mínimo')
    await user.click(within(sheet).getByRole('button', { name: 'Marcar jantar' }))
    await waitFor(() =>
      expect(entry(TODAY, 'jantar')).toMatchObject({
        place: 'out',
        name: 'Mussarela e xablau',
        kcal: 180,
        partial: true,
      }),
    )
  })

  it('comi fora sem saber quanto: fica sem conta, e não zero', async () => {
    const user = userEvent.setup()
    open(`/alimentacao?comi=${TODAY}_jantar`)
    const sheet = await screen.findByRole('dialog', { name: 'O que você comeu' })
    await user.type(within(sheet).getByLabelText('O que e quanto'), 'rodízio')
    await user.click(within(sheet).getByRole('button', { name: 'Deixar sem conta' }))
    await user.click(within(sheet).getByRole('button', { name: 'Marcar jantar' }))
    await waitFor(() => expect(entry(TODAY, 'jantar')).toMatchObject({ name: 'Rodízio', kcal: null }))
    expect(entry(TODAY, 'jantar')?.eaten_at).toBeTruthy()
  })

  it('a lista sai do plano; "sempre tenho" vale para as outras semanas', async () => {
    const user = userEvent.setup()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    addEntry('2026-12-24', 'jantar', { dish_id: 'd2', name: 'Queijo quente' })
    addEntry('2026-12-25', 'jantar', { place: 'leftover', dish_id: 'd2', name: 'Queijo quente' })
    open('/alimentacao?compras=1')
    const sheet = await screen.findByRole('dialog', { name: 'No mercado' })
    expect(within(sheet).getAllByRole('checkbox')).toHaveLength(2)
    // Sobras não pedem compra: 60 g, e não 120.
    expect(within(sheet).getByRole('checkbox', { name: /Mussarela/ })).toHaveTextContent('60 g')

    await user.click(within(sheet).getByRole('checkbox', { name: /Granola/ }))
    expect(within(sheet).getByRole('checkbox', { name: /Granola/ })).toBeChecked()
    await waitFor(() => expect(groceries()).toMatchObject([{ week: '2026-12-21', got: true, manual: false }]))

    await user.click(within(sheet).getByRole('button', { name: 'Opções de Mussarela' }))
    await user.click(within(sheet).getByRole('button', { name: 'Sempre tenho' }))
    await waitFor(() => expect(within(sheet).queryByRole('checkbox', { name: /Mussarela/ })).toBeNull())
    expect(within(sheet).getByRole('region', { name: 'Sempre tenho' })).toHaveTextContent('Mussarela')
    await waitFor(() => expect(groceries().find((g) => g.week === null)).toMatchObject({ got: true }))

    await user.click(within(sheet).getByRole('button', { name: 'Item' }))
    await user.type(within(sheet).getByLabelText('Acrescentar à lista'), 'papel toalha')
    await user.click(within(sheet).getByRole('button', { name: 'Pôr' }))
    expect(await within(sheet).findByRole('checkbox', { name: /papel toalha/i })).not.toBeChecked()
    await waitFor(() =>
      expect(groceries().find((g) => g.manual)).toMatchObject({ week: '2026-12-21', got: false }),
    )
  })

  it('refeições livres: cria a quinta, e a meta é o número que a pessoa digita', async () => {
    const user = userEvent.setup()
    open('/alimentacao?refeicoes=1')
    const sheet = await screen.findByRole('dialog', { name: 'Refeições e meta' })
    await user.click(within(sheet).getByRole('button', { name: 'Nova refeição' }))
    await user.type(within(sheet).getByLabelText('Nome da refeição 5'), 'Pré-treino')
    await user.type(within(sheet).getByLabelText('Calorias (kcal)'), '2.200')
    await user.click(within(sheet).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(h.db.tables.food_meals).toHaveLength(5))
    expect(h.db.tables.food_meals?.[4]).toMatchObject({ name: 'Pré-treino', hidden: false })
    await waitFor(() =>
      expect((h.db.tables.profiles?.[0] as { preferences: Row }).preferences.food_goal).toEqual({
        kcal: 2200,
        protein: null,
        carbs: null,
        fat: null,
      }),
    )
  })

  it('contas desligadas: a tela conta refeições e nenhum lugar mostra calorias', async () => {
    const profile = h.db.tables.profiles?.[0] as { preferences: Row }
    profile.preferences.food_counts_hidden = true
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/alimentacao')
    const table = await screen.findByRole('region', { name: 'Hoje' })
    expect(table).toHaveTextContent('0 de 4 refeições feitas hoje')
    expect(screen.queryByText(/kcal|caloria/i)).toBeNull()
  })

  it('sem prato nenhum, a tela faz uma pergunta só, e o primeiro prato vai para a mesa', async () => {
    const user = userEvent.setup()
    h.db.tables.food_dishes = []
    open('/alimentacao')
    const first = await screen.findByRole('region', { name: 'Primeiro prato' })
    expect(screen.queryByRole('region', { name: 'A semana' })).toBeNull()
    await user.click(within(first).getByRole('button', { name: 'Criar prato' }))
    expect(within(first).getByRole('alert')).toHaveTextContent('Escreva ao menos um ingrediente')
    await user.type(within(first).getByLabelText('O que vai no prato'), 'granola 80 g, mussarela 30 g')
    expect(within(first).getByRole('region', { name: 'O prato' })).toHaveTextContent('410')
    await user.click(within(first).getByRole('button', { name: 'Criar prato' }))
    const table = await screen.findByRole('region', { name: 'Hoje' })
    expect(within(table).getByRole('heading', { name: 'Granola e mussarela' })).toBeInTheDocument()
    await waitFor(() => expect(entry(TODAY, 'jantar')?.dish_id).toBe(h.db.tables.food_dishes?.[0]?.id))
  })

  it('a semana mostra um dia por vez com os nomes', async () => {
    const user = userEvent.setup()
    addEntry('2026-12-24', 'jantar', { dish_id: 'd2', name: 'Queijo quente' })
    addEntry('2026-12-25', 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/alimentacao')
    const week = await screen.findByRole('region', { name: 'A semana' })
    // Amanhã já vem aberto.
    const friday = within(week).getByRole('button', { name: 'Nomes dos pratos de sex 25' })
    expect(within(week).getByRole('button', { name: 'Nomes dos pratos de qui 24' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await user.click(friday)
    expect(friday).toHaveAttribute('aria-expanded', 'true')
    expect(friday).toHaveFocus()
    expect(within(week).getByRole('button', { name: 'Nomes dos pratos de qui 24' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await user.click(within(week).getByRole('button', { name: /^Jantar de sexta.*Granola da casa/ }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Granola da casa' })).toBeInTheDocument()
  })
})

describe('computador', () => {
  let restore: () => void
  beforeEach(() => {
    restore = wideScreen()
  })
  afterEach(() => restore())

  it('a semana inteira em bandejas, e o congelador da véspera junto das compras', async () => {
    const user = userEvent.setup()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    addEntry('2026-12-24', 'almoco', { dish_id: 'd2', name: 'Queijo quente' })
    open('/alimentacao')
    expect(await screen.findByRole('heading', { level: 1, name: 'Alimentação' })).toBeInTheDocument()
    const week = await screen.findByRole('region', { name: 'A semana' })
    expect(week).toHaveTextContent('21 a 27 de dezembro')
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)
    expect(
      within(week).getByRole('button', { name: /^Almoço de amanhã:.*Queijo quente/ }),
    ).toBeInTheDocument()

    const shop = screen.getByRole('region', { name: 'Compras' })
    const cold = within(shop).getByRole('checkbox', { name: /^Tirar do congelador.*Queijo quente/ })
    await user.click(cold)
    await waitFor(() => expect(entry('2026-12-24', 'almoco')?.thawed_at).toBeTruthy())
    await waitFor(() =>
      expect(within(shop).getByRole('checkbox', { name: /^Tirado do congelador/ })).toBeChecked(),
    )
    await user.click(within(shop).getByRole('button', { name: 'Por corredor' }))
    expect(within(shop).getByRole('region', { name: 'Mercearia' })).toHaveTextContent('Granola')
  })

  it('as sugestões aparecem na semana: aceita uma, depois todas, e desfaz', async () => {
    const user = userEvent.setup()
    for (const day of ['02', '09', '16'])
      addEntry(`2026-12-${day}`, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/alimentacao?preencher=1')
    const week = await screen.findByRole('region', { name: 'A semana' })
    const offers = () => within(week).queryAllByRole('button', { name: /, sugestão:/ })
    await waitFor(() => expect(offers().length).toBeGreaterThan(2))
    const total = offers().length
    const before = entries().length
    // Nada entra no plano sem o toque.
    expect(within(week).getByRole('button', { name: `Pôr as ${total} no plano` })).toBeInTheDocument()
    await user.click(offers()[0] as HTMLElement)
    await waitFor(() => expect(entries()).toHaveLength(before + 1))
    expect(offers()).toHaveLength(total - 1)

    await user.click(within(week).getByRole('button', { name: `Pôr as ${total - 1} no plano` }))
    await waitFor(() => expect(entries()).toHaveLength(before + total))
    for (const e of entries().slice(before)) expect(['d1', 'd2']).toContain(e.dish_id)
    expect(offers()).toHaveLength(0)
    await user.click(screen.getAllByRole('button', { name: 'Desfazer' }).at(-1) as HTMLElement)
    await waitFor(() => expect(entries()).toHaveLength(before + 1))
  })

  it('prato novo: ingrediente fora da tabela ganha rótulo, e a conta sai por porção', async () => {
    const user = userEvent.setup()
    open('/alimentacao?prato=novo&nome=Barrinha')
    const form = await screen.findByRole('dialog', { name: 'Novo prato' })
    await user.type(within(form).getByLabelText('O que vai no prato'), 'granola 80 g, xablau 50 g')
    expect(within(form).getByRole('region', { name: 'Conta por porção' })).toHaveTextContent('320')
    await user.click(within(form).getByRole('button', { name: /^Xablau.*Trocar alimento/ }))
    await user.click(within(form).getByRole('button', { name: /pelo rótulo/ }))
    const label = await screen.findByRole('dialog', { name: 'Alimento do rótulo' })
    for (const [name, value] of [
      ['Porção do rótulo, em gramas', '100'],
      ['Calorias (kcal)', '200'],
      ['Proteína (g)', '10'],
      ['Carboidrato (g)', '20,5'],
      ['Gordura (g)', '5'],
    ] as const)
      await user.type(within(label).getByLabelText(name), value)
    await user.click(within(label).getByRole('button', { name: 'Salvar alimento' }))
    await waitFor(() =>
      expect(within(form).getByRole('region', { name: 'Conta por porção' })).toHaveTextContent('420'),
    )
    await user.click(within(form).getByRole('button', { name: 'Mais porções que rende' }))
    expect(within(form).getByRole('region', { name: 'Conta por porção' })).toHaveTextContent('210')
    await user.click(within(form).getByRole('button', { name: 'Criar prato' }))
    await waitFor(() => expect(h.db.tables.food_dishes).toHaveLength(3))
    expect(h.db.tables.food_dishes?.[2]).toMatchObject({
      name: 'Barrinha',
      servings: 2,
      items: [{ food: 'own:granola' }, { name: 'Xablau', grams: 50 }],
    })
  })

  it('semana que passou é só para consultar; a que vem ainda não tem plano', async () => {
    const user = userEvent.setup()
    addEntry('2026-12-16', 'jantar', { dish_id: 'd1', name: 'Granola da casa', eaten_at: STAMP, kcal: 320 })
    open('/alimentacao?semana=2026-12-14')
    const week = await screen.findByRole('region', { name: 'A semana' })
    expect(within(week).getByRole('button', { name: /^Jantar de quarta:.*320 kcal/ })).toBeInTheDocument()
    expect(week).toHaveTextContent('1 de 28 com registro')
    expect(within(week).queryByText('+ Planejar')).toBeNull()
    expect(within(week).queryByRole('button', { name: /^Preencher/ })).toBeNull()

    await user.click(within(week).getByRole('button', { name: 'Próxima semana' }))
    await user.click(within(week).getByRole('button', { name: 'Próxima semana' }))
    expect(week).toHaveTextContent('28 dez a 3 de janeiro')
    expect(within(week).getByRole('button', { name: 'Próxima semana' })).toHaveFocus()
    expect(within(week).getAllByText('+ Planejar')).toHaveLength(28)
    await user.click(within(week).getByRole('button', { name: 'Esta semana' }))
    expect(week).toHaveTextContent('21 a 27 de dezembro')
  })

  it('erro ao carregar oferece tentar de novo', async () => {
    const user = userEvent.setup()
    h.db.failNext.food_meals = 'caiu'
    open('/alimentacao')
    expect(await screen.findByText('Não deu para carregar as refeições')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('region', { name: 'Hoje' })).toBeInTheDocument()
  })

  it('o Dashboard avisa do congelador e das compras, e resolve dali', async () => {
    const user = userEvent.setup()
    addEntry('2026-12-24', 'almoco', { dish_id: 'd2', name: 'Queijo quente' })
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    const { router } = open('/')
    const look = await screen.findByRole('region', { name: 'Vale olhar' }, { timeout: 4000 })
    // Falta comprar para hoje e para amanhã: vale só a lista mais próxima.
    expect(
      within(look)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining('Tire do congelador: Queijo quente'),
      expect.stringContaining('Falta 1 item para hoje'),
    ])
    await user.click(within(look).getByRole('button', { name: /^Feito: Tire do congelador/ }))
    await waitFor(() => expect(entry('2026-12-24', 'almoco')?.thawed_at).toBeTruthy())
    await waitFor(() => expect(within(look).getAllByRole('listitem')).toHaveLength(1))
    await user.click(within(look).getByRole('button', { name: /^Ver lista/ }))
    expect(router.state.location.pathname).toBe('/alimentacao')
    expect(await screen.findByRole('dialog', { name: 'No mercado' })).toBeInTheDocument()
  })

  it('o Dashboard mostra a próxima refeição e marca dali', async () => {
    const user = userEvent.setup()
    addEntry(TODAY, 'jantar', { dish_id: 'd1', name: 'Granola da casa' })
    open('/')
    const widget = await screen.findByRole('region', { name: 'Alimentação' })
    expect(widget).toHaveTextContent('Granola da casa')
    const mark = within(widget).getByRole('button', { name: 'Comi' })
    await waitFor(() => expect(mark).toBeEnabled())
    await user.click(mark)
    await waitFor(() => expect(entry(TODAY, 'jantar')).toMatchObject({ kcal: 320 }))
  })
})
