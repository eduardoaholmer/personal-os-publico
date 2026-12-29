import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, seed, signIn, waitForOfflineReady } from './support'

type Log = { day: string; deleted_at: string | null }

/** O botão de hoje: "Marcar Ler" no computador, "Ler, hoje: por fazer" no celular. */
const toMark = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^(Marcar ${name}|${name}, hoje: por fazer)$`) })
const marked = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^(Feito ${name}|${name}, hoje: feito)$`) })

test('hábito sem internet: marca, fecha o app, desfaz e sincroniza ao voltar', async ({ page, context }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  await page.goto('/habitos')
  await page.getByLabel('Novo hábito').fill('ler todo dia')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Falta Ler')).toBeVisible()

  let habitId = ''
  await expect
    .poll(async () => {
      const rows = await rest<{ id: string }[]>('habits?select=id')
      habitId = rows[0]?.id ?? ''
      return rows.length
    })
    .toBe(1)
  await seed(rest, 'habits', { workspace_id: workspace, name: 'Beber água', starts_on: '2026-01-01' })
  await waitForOfflineReady(page)
  // O segundo hábito nasceu fora do app: a leitura guardada vale por 30 s antes de buscar de novo.
  await expect(async () => {
    await page.reload()
    await expect(page.getByText('Faltam Ler e Beber água')).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 45_000 })
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(1500)

  await context.setOffline(true)
  await toMark(page, 'Ler').click()
  await toMark(page, 'Beber água').click()
  await expect(page.getByText('Dia completo')).toBeVisible()
  await expect(
    page
      .getByText(/Offline/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible()
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.getByText('Dia completo')).toBeVisible()
  await marked(page, 'Beber água').click()
  await expect(page.getByText('Falta Beber água')).toBeVisible()

  // Enquanto isso, outro aparelho marcou o mesmo dia: os dois registros convivem.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  await seed(rest, 'habit_logs', { habit_id: habitId, day: today })
  // Depois de enviar a fila, o app busca tudo de novo e recebe os dois.
  const both = page.waitForResponse(
    async (response) => {
      if (response.request().method() !== 'GET' || !response.url().includes('/rest/v1/habit_logs'))
        return false
      const logs = (await response.json().catch(() => [])) as (Log & { habit_id: string })[]
      return logs.filter((l) => l.habit_id === habitId && !l.deleted_at).length === 2
    },
    { timeout: 45_000 },
  )
  await context.setOffline(false)
  await both

  const active = async () =>
    (await rest<Log[]>(`habit_logs?select=day,deleted_at&habit_id=eq.${habitId}`)).filter(
      (l) => !l.deleted_at,
    )
  expect(await active()).toHaveLength(2)
  await expect(page.getByText('Tudo sincronizado').filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText('Falta Beber água')).toBeVisible()

  // Um toque desfaz o dia inteiro, mesmo com dois registros.
  await marked(page, 'Ler').click()
  await expect(page.getByText('Faltam Ler e Beber água')).toBeVisible()
  await expect.poll(async () => (await active()).length, { timeout: 45_000 }).toBe(0)
})
