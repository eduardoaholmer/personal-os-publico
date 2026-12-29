import { expect, type Locator, type Page, test } from '@playwright/test'

import { api, firstWorkspace, forgetScreens, isPhone, seed, signIn } from './support'

/** O dia de hoje mais `n`, no fuso do perfil. */
const inDays = (n: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(Date.now() + n * 86_400_000)
const dueAt = (day: string) => `${day}T00:00:00+00:00`

/** Entra e abre Tarefas com três de hoje e uma sem data. */
async function openTasks(page: Page) {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const task = (title: string, due_at: string | null) => ({
    id: crypto.randomUUID(),
    workspace_id,
    title,
    due_at,
  })
  const today = `${inDays(0)}T00:00:00Z`
  await seed(rest, 'tasks', [
    task('Revisar o contrato', today),
    task('Regar as plantas', today),
    task('Ligar para o banco', today),
    task('Escolher a tinta', null),
  ])
  await forgetScreens(page)
  await page.goto('/tarefas')
  await expect(page.getByRole('region', { name: 'Hoje', exact: true })).toBeVisible()
  const field = async (title: string, name: 'due_at' | 'status') =>
    (await rest(`tasks?title=eq.${title}&select=${name}`))[0]?.[name]
  return { rest, field }
}

const group = (page: Page, name: string | RegExp) =>
  page.getByRole('region', { name: 'Lista de tarefas' }).getByRole('region', { name, exact: true })
const day = (page: Page, key: string) => page.locator(`[data-day="${key}"]`)

test('Tarefas: adiar pela data, desfazer, e escrever para um dia escolhido', async ({ page }) => {
  const { field } = await openTasks(page)
  const tomorrow = inDays(1)

  await page.getByRole('button', { name: /^Quando: Revisar o contrato/ }).click()
  const menu = page.getByRole('dialog', { name: 'Quando?' })
  await expect(menu.getByRole('button', { name: /^Hoje/ })).toBeFocused()
  await expect(menu.getByRole('button', { name: /^Hoje/ })).toContainText('2 tarefas')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(menu).toBeHidden()
  await expect(group(page, 'Amanhã').getByText('Revisar o contrato')).toBeVisible()
  // Quem usa teclado continua na mesma tarefa, que mudou de lugar.
  await expect(page.getByRole('button', { name: /^Quando: Revisar o contrato/ })).toBeFocused()
  await expect.poll(() => field('Revisar o contrato', 'due_at')).toBe(dueAt(tomorrow))
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(group(page, 'Hoje').getByText('Revisar o contrato')).toBeVisible()
  await expect.poll(() => field('Revisar o contrato', 'due_at')).toBe(dueAt(inDays(0)))

  await day(page, tomorrow).click()
  await expect(page.getByText('Dia livre')).toBeVisible()
  await page.getByLabel('Adicionar tarefa').fill('Comprar café')
  await page.keyboard.press('Enter')
  await expect(day(page, tomorrow)).toHaveAccessibleName(/1 aberta$/)
  await expect.poll(() => field('Comprar café', 'due_at')).toBe(dueAt(tomorrow))
  await page.getByRole('button', { name: 'Ver todas' }).click()
  await expect(group(page, 'Amanhã').getByText('Comprar café')).toBeVisible()
})

test('Tarefas: Esc fecha os detalhes, guarda o texto e devolve o foco', async ({ page }) => {
  const { rest } = await openTasks(page)
  const row = page.getByRole('button', { name: /^Regar as plantas/ })
  await row.focus()
  await page.keyboard.press('Enter')
  const notes = page.getByLabel('Notas da tarefa')
  await notes.fill('Só as da varanda')
  await notes.press('Escape')
  await expect(notes).toBeHidden()
  await expect(row).toBeFocused()
  await expect
    .poll(async () => (await rest('tasks?title=eq.Regar as plantas&select=notes'))[0]?.notes)
    .toBe('Só as da varanda')
})

test('Tarefas: arrastar a linha até um dia', async ({ page }) => {
  test.skip(isPhone(page), 'No celular a linha desliza para os lados')
  const { field } = await openTasks(page)
  const target = inDays(2)
  const drag = async (title: string, to: Locator) => {
    const row = page.getByRole('button', { name: new RegExp(`^${title}`) })
    await row.click({ trial: true })
    const from = await row.boundingBox()
    const box = await to.boundingBox()
    if (!from || !box) throw new Error('fora da tela')
    await page.mouse.move(from.x + 40, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + 60, from.y + from.height / 2 - 10, { steps: 3 })
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 })
  }

  // Esc no meio do caminho desiste.
  await drag('Ligar para o banco', day(page, target))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(group(page, 'Hoje').getByText('Ligar para o banco')).toBeVisible()

  await drag('Ligar para o banco', day(page, target))
  await page.mouse.up()
  await expect.poll(() => field('Ligar para o banco', 'due_at')).toBe(dueAt(target))
  await expect(group(page, 'Hoje').getByText('Ligar para o banco')).toBeHidden()
  // Soltar não conta como clique: os detalhes não abrem.
  await expect(page.getByLabel('Título')).toBeHidden()

  // As sem data também vão.
  await drag('Escolher a tinta', day(page, target))
  await page.mouse.up()
  await expect.poll(() => field('Escolher a tinta', 'due_at')).toBe(dueAt(target))
  await expect(page.getByRole('region', { name: /^Sem data/ })).toBeHidden()
})

test('Tarefas: no celular, deslizar conclui ou abre "Quando?"', async ({ page }) => {
  test.skip(!isPhone(page), 'No computador se arrasta até o dia')
  const { field } = await openTasks(page)
  const client = await page.context().newCDPSession(page)
  const swipe = async (title: string, dx: number) => {
    const row = page.getByRole('button', { name: new RegExp(`^${title}`) })
    // Espera a linha parar no lugar e nada na frente dela.
    await row.click({ trial: true })
    const box = await row.boundingBox()
    if (!box) throw new Error('fora da tela')
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const at = (px: number) => [{ x: px, y }]
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x) })
    for (let i = 1; i <= 8; i++)
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x + (dx * i) / 8) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }

  // Curto demais: volta sem mudar nada.
  await swipe('Regar as plantas', 40)
  await expect(page.getByRole('checkbox', { name: 'Concluir: Regar as plantas' })).not.toBeChecked()

  await swipe('Regar as plantas', 120)
  await expect(page.getByRole('checkbox', { name: 'Reabrir: Regar as plantas' })).toBeChecked()
  await expect.poll(() => field('Regar as plantas', 'status')).toBe('done')

  await swipe('Ligar para o banco', -120)
  const menu = page.getByRole('dialog', { name: 'Quando?' })
  await menu.getByRole('button', { name: /^Sem data/ }).click()
  await expect(page.getByRole('region', { name: /^Sem data/ }).getByText('Ligar para o banco')).toBeVisible()
  await expect.poll(() => field('Ligar para o banco', 'due_at')).toBeNull()
})
