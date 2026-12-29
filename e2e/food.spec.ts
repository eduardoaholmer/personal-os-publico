import { expect, type Page, test } from '@playwright/test'

import { api, forgetScreens, signIn, waitForOfflineReady } from './support'

type Meal = { id: string; name: string }
type Entry = { name: string; eaten_at: string | null; kcal: number | null; dish_id: string | null }
type Rest = Awaited<ReturnType<typeof api>>

/** Deixa só o jantar no plano, na hora de agora: a próxima refeição é ele a qualquer hora do dia. */
async function onlyDinner(page: Page, rest: Rest) {
  let meals: Meal[] = []
  await expect
    .poll(async () => (meals = await rest<Meal[]>('food_meals?select=id,name&order=position')).length)
    .toBe(4)
  const dinner = meals.find((m) => m.name === 'Jantar')
  if (!dinner) throw new Error('A conta nova nasceu sem o jantar.')
  const at_time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())
  await rest(`food_meals?id=neq.${dinner.id}`, { method: 'PATCH', body: JSON.stringify({ hidden: true }) })
  await rest(`food_meals?id=eq.${dinner.id}`, { method: 'PATCH', body: JSON.stringify({ at_time }) })
  await forgetScreens(page)
}
const entries = (rest: Rest) =>
  rest<Entry[]>('food_entries?select=name,eaten_at,kcal,dish_id&deleted_at=is.null')

test('do prato à lista, e a refeição marcada sem internet', async ({ page, context }) => {
  await signIn(page)
  const rest = await api(page)
  await onlyDinner(page, rest)

  await page.goto('/alimentacao')
  // Conta nova: a tela faz uma pergunta só, e dá para anotar a refeição sem criar um prato antes.
  const hero = page.getByRole('region', { name: 'Hoje', exact: true })
  await page.getByRole('button', { name: 'Anotar só uma refeição, sem prato' }).click()
  const plan = page.getByRole('dialog', { name: /^Jantar/ })
  await plan.getByLabel(/^Procurar um prato/).fill('arroz com tomate')
  await plan.getByRole('button', { name: /Criar o prato/ }).click()

  const dish = page.getByRole('dialog', { name: 'Novo prato' })
  await dish.getByLabel('O que vai no prato').fill('arroz 100 g, tomate 1')
  await expect(dish.getByRole('region', { name: 'Conta por porção' })).toContainText('kcal')
  await dish.getByRole('button', { name: 'Criar prato' }).click()

  // O prato novo já entra na refeição de onde veio, e a lista sai dele.
  await expect(hero.getByText('Arroz com tomate').first()).toBeVisible()
  await expect(hero.getByText('! Faltam arroz e tomate')).toBeVisible()
  await expect.poll(async () => (await entries(rest))[0]?.dish_id).toBeTruthy()

  await waitForOfflineReady(page)
  await expect(hero.getByText('! Faltam arroz e tomate')).toBeVisible()
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await page.goto('/alimentacao?compras=1')
  const market = page.getByRole('dialog', { name: 'No mercado' })
  await market.getByRole('checkbox', { name: /Arroz/ }).click()
  await expect(market.getByRole('checkbox', { name: /Arroz/ })).toBeChecked()
  await market.getByRole('button', { name: 'Fechar' }).click()
  // Enquanto o painel está aberto, o prato atrás dele não recebe o foco.
  await expect(market).toBeHidden()
  await expect(hero.getByText('! Falta tomate')).toBeVisible()
  // A tabela de alimentos vem com o app: a conta sai sem internet.
  await hero.getByRole('button', { name: 'Deslize quando comer' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Jantar: marcado')).toBeVisible()
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(hero).toBeVisible()
  await expect(hero.getByText('! Falta tomate')).toHaveCount(0)

  await context.setOffline(false)
  await expect.poll(async () => (await entries(rest))[0]?.eaten_at, { timeout: 45_000 }).toBeTruthy()
  const [saved] = await entries(rest)
  expect(saved?.name).toBe('Arroz com tomate')
  // Arroz 128 kcal em 100 g, mais um tomate.
  expect(saved?.kcal).toBeGreaterThan(128)
  expect(saved?.kcal).toBeLessThan(160)
  const bought = await rest<{ name: string; got: boolean }[]>('food_groceries?select=name,got')
  expect(bought).toEqual([{ name: 'Arroz', got: true }])
})
