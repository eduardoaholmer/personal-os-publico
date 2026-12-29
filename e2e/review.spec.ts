import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, forgetScreens, isPhone, seed, signIn, waitForOfflineReady } from './support'

type Rest = Awaited<ReturnType<typeof api>>

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

/** Entra com três coisas atrasadas (uma é marco), uma sem data e uma feita. Vale em qualquer dia da semana. */
async function openReview(page: Page) {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const [first, second, loose, project_id, milestone] = Array.from({ length: 5 }, () => crypto.randomUUID())
  await seed(rest, 'projects', { id: project_id, workspace_id, name: 'Site novo' })
  await seed(rest, 'milestones', { id: milestone, project_id, name: 'Textos prontos', due_on: inDays(-10) })
  await seed(rest, 'tasks', [
    { id: first, workspace_id, title: 'Ligar para a gráfica', due_at: `${inDays(-12)}T00:00:00Z` },
    { id: second, workspace_id, title: 'Comprar a tinta', due_at: `${inDays(-11)}T00:00:00Z` },
    { id: loose, workspace_id, title: 'Trocar a lâmpada', due_at: null },
  ])
  await forgetScreens(page)
  await page.goto('/revisao')
  const decide = page.getByRole('region', { name: 'Para decidir' })
  await expect(decide.getByRole('heading', { name: 'Ligar para a gráfica' })).toBeVisible()
  return { rest, decide, first, second, loose, milestone }
}

const dueOf = async (rest: Rest, id: string | undefined) =>
  (await rest<{ due_at: string | null }[]>(`tasks?id=eq.${id}&select=due_at`))[0]?.due_at?.slice(0, 10) ??
  null

test('Revisão: decidir uma por vez, até a semana ficar decidida', async ({ page }) => {
  const { rest, decide, first, second, loose, milestone } = await openReview(page)
  await decide.getByRole('button', { name: /^Passar para (?!.*\d)/ }).click()
  await expect(decide.getByRole('heading', { name: 'Comprar a tinta' })).toBeVisible()
  await expect.poll(() => dueOf(rest, first)).not.toBe(inDays(-12))
  expect(((await dueOf(rest, first)) as string) >= inDays(-1)).toBe(true)

  if (isPhone(page)) {
    await decide.getByRole('group', { name: 'Outro dia' }).getByRole('button').last().tap()
  } else {
    // Com o mouse, o bilhete vai até o dia.
    const slip = await decide.getByRole('heading', { name: 'Comprar a tinta' }).boundingBox()
    const last = page.getByRole('region', { name: 'A semana que vem' }).getByRole('button').last()
    const day = await last.boundingBox()
    if (!slip || !day) throw new Error('sem bilhete ou sem dia')
    await page.mouse.move(slip.x + 40, slip.y + 60)
    await page.mouse.down()
    await page.mouse.move(day.x + 120, day.y + day.height / 2, { steps: 8 })
    await page.mouse.up()
    await expect(last).toContainText('Comprar a tinta')
  }
  await expect(decide.getByRole('heading', { name: 'Textos prontos' })).toBeVisible()
  await expect.poll(() => dueOf(rest, second)).not.toBe(inDays(-11))

  await decide.getByRole('button', { name: 'Já fiz' }).click()
  await expect(decide.getByRole('heading', { name: 'Semana decidida' })).toBeVisible()
  await expect
    .poll(
      async () =>
        (await rest<{ completed_at: string | null }[]>(`milestones?id=eq.${milestone}`))[0]?.completed_at,
    )
    .toBeTruthy()

  // Sem data só entra se a pessoa quiser.
  await decide.getByRole('button', { name: 'Encaixar a sem data' }).click()
  await expect(decide.getByRole('heading', { name: 'Trocar a lâmpada' })).toBeVisible()
  await page.keyboard.press('7')
  await expect(decide.getByRole('heading', { name: 'Semana decidida' })).toBeVisible()
  await expect.poll(() => dueOf(rest, loose)).toBeTruthy()

  // A linha fica em Anotações.
  await decide.getByRole('button', { name: 'Escrever uma linha' }).click()
  await page.keyboard.type('Fechei as cores')
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name: 'Abrir a nota' }).click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(/^Revisão da semana: /)
  await expect(page.getByRole('textbox', { name: 'Conteúdo da anotação' })).toHaveText('Fechei as cores')
})

test('Revisão sem internet: decide, fecha o app e sobe ao voltar', async ({ page, context }) => {
  const { rest, decide, first } = await openReview(page)
  await waitForOfflineReady(page)
  await expect(decide.getByRole('heading', { name: 'Ligar para a gráfica' })).toBeVisible()
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await decide.getByRole('button', { name: 'Sem data' }).click()
  await expect(decide.getByRole('heading', { name: 'Comprar a tinta' })).toBeVisible()
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(decide.getByRole('heading', { name: 'Comprar a tinta' })).toBeVisible()
  expect(await dueOf(rest, first)).toBe(inDays(-12))

  await context.setOffline(false)
  await expect.poll(() => dueOf(rest, first), { timeout: 45_000 }).toBeNull()
})
