import { expect, test } from '@playwright/test'

import { api, forgetScreens, isPhone, openCapture, signIn, waitForOfflineReady } from './support'

type Idea = { title: string; for_whom: string; project_id: string | null }

test('a ideia anotada sem internet ganha respostas e vira um projeto com a primeira tarefa', async ({
  page,
  context,
}) => {
  await signIn(page)
  const rest = await api(page)
  const ideas = () =>
    rest<Idea[]>('ideas?select=title,for_whom,project_id&deleted_at=is.null&order=created_at')

  await page.goto('/ideias')
  const field = page.getByRole('textbox', { name: 'Anote uma ideia' })
  await field.fill('Clube de leitura')
  await field.press('Enter')
  const photo = page.getByRole('button', { name: /^Clube de leitura/ })
  await expect(photo).toHaveAccessibleName(/capturada, ?hoje$/)
  await expect.poll(async () => (await ideas()).length).toBe(1)

  await waitForOfflineReady(page)
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  const capture = await openCapture(page)
  await capture.getByRole('radio', { name: 'Ideia' }).click()
  await capture.getByRole('textbox').fill('Horta na varanda')
  await expect(capture.getByRole('button', { name: /Salvar no aparelho/ })).toBeEnabled()
  await capture.getByRole('textbox').press('Enter')
  await expect(page.getByRole('button', { name: /^Horta na varanda/ })).toBeVisible()

  // Cada resposta leva o cursor à próxima, e a etapa acompanha.
  await photo.click()
  const hand = page.getByRole('article', { name: 'Ideia na mão' })
  await hand.getByRole('textbox', { name: 'Para quem é?' }).fill('A turma toda')
  await page.keyboard.press('Enter')
  await expect(hand.getByRole('textbox', { name: 'O que falta descobrir?' })).toBeFocused()
  await page.keyboard.type('Quem topa')
  await page.keyboard.press('Enter')
  await expect(hand.getByRole('textbox', { name: 'Qual é o primeiro passo?' })).toBeFocused()
  await page.keyboard.type('Chamar três pessoas')
  await page.keyboard.press('Enter')
  await expect(hand).toContainText('Planejada')

  // O projeto e o que nasce com ele saem da fila na ordem certa, mesmo criados sem internet.
  await hand.getByRole('button', { name: 'Virar projeto' }).click()
  const outcome = page.getByRole('region', { name: 'Saíram do papel' })
  await expect(outcome.getByText('0 de 1 tarefa')).toBeVisible()

  await context.setOffline(false)
  await expect
    .poll(async () => (await ideas()).map((i) => [i.title, i.for_whom, Boolean(i.project_id)]), {
      timeout: 45_000,
    })
    .toEqual([
      ['Clube de leitura', 'A turma toda', true],
      ['Horta na varanda', '', false],
    ])
  await expect
    .poll(() => rest('tasks?select=title&project_id=not.is.null'))
    .toEqual([{ title: 'Chamar três pessoas' }])
  await expect.poll(() => rest('project_decisions?select=question')).toEqual([{ question: 'Quem topa' }])
  await outcome.getByRole('link', { name: /Clube de leitura/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Clube de leitura' })).toBeVisible()
  if (!isPhone(page)) await expect(page.getByText('Para quem é: A turma toda')).toBeVisible()
})

test('Enter antes de os espaços chegarem não se perde', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await forgetScreens(page)
  await page.route('**/rest/v1/workspaces*', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/ideias')
  const field = page.getByRole('textbox', { name: 'Anote uma ideia' })
  await field.fill('Clube de leitura')
  await field.press('Enter')
  await expect(field).toHaveValue('Clube de leitura')
  release()
  await expect(page.getByRole('button', { name: /^Clube de leitura/ })).toBeVisible()
  await expect(field).toHaveValue('')
  await expect.poll(() => rest('ideas?select=title')).toEqual([{ title: 'Clube de leitura' }])
})
