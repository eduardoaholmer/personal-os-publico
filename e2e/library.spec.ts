import { expect, test } from '@playwright/test'

import { api, isPhone, signIn, waitForOfflineReady } from './support'

type Saved = { title: string; url: string; kind: string; read_at: string | null; takeaway: string }

test('do link compartilhado ao lido, também sem internet', async ({ page, context }) => {
  await signIn(page)
  const rest = await api(page)
  const links = () =>
    rest<Saved[]>('saved_links?select=title,url,kind,read_at,takeaway&deleted_at=is.null&order=created_at')

  // O caminho que o "Compartilhar" do Android usa.
  const shared = new URLSearchParams({ title: 'Como ler melhor', text: 'https://example.com/a?utm_source=x' })
  await page.goto(`/compartilhar?${shared}`)
  const capture = page.getByRole('dialog', { name: 'Captura rápida' })
  await expect(capture.getByRole('radio', { name: 'Link' })).toBeChecked()
  await expect(page).toHaveURL('/')
  await expect(capture.getByRole('button', { name: /Salvar link/ })).toBeEnabled()
  await capture.getByRole('button', { name: /Salvar link/ }).click()
  await expect.poll(async () => (await links())[0]?.url).toBe('https://example.com/a')

  await page.goto('/biblioteca')
  const stand = page.getByRole('region', { name: 'O que está na banca' })
  await expect(stand.getByRole('button', { name: /^Como ler melhor ?, para ler/ })).toBeVisible()
  // No computador a sugestão do dia já está na mão; no celular, ela abre com um toque.
  if (isPhone(page)) await page.getByRole('button', { name: /^Sugestão de hoje/ }).click()
  const hand = page.getByRole('article', { name: 'Link na mão' })
  await expect(hand.getByRole('heading', { name: 'Como ler melhor' })).toBeVisible()

  // Abrir leva a outra aba, sem contar de onde veio.
  await context.route('https://example.com/**', (route) => route.fulfill({ body: 'texto' }))
  const popup = page.waitForEvent('popup')
  await hand.getByRole('link', { name: /^Abrir/ }).click()
  const tab = await popup
  expect(tab.url()).toBe('https://example.com/a')
  expect(await tab.evaluate(() => document.referrer)).toBe('')
  await tab.close()

  await waitForOfflineReady(page)
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await hand.getByRole('button', { name: 'Já li' }).click()
  await expect(hand).toContainText('Lido')
  await hand.getByRole('textbox', { name: 'O que ficou?' }).fill('Devagar rende mais.')
  await page.keyboard.press('Enter')
  const shelf = page.getByRole('region', { name: 'Estante' })
  await expect(shelf.getByRole('button', { name: /^Como ler melhor/, pressed: true })).toBeVisible()
  await expect(shelf.getByText('Devagar rende mais.')).toBeVisible()
  const field = page.getByRole('textbox', { name: 'Cole um link para salvar' })
  await field.fill('example.com/guia-de-tipografia')
  await field.press('Enter')
  await expect(stand.getByRole('button', { name: /^Guia de tipografia/ })).toBeVisible()
  const keys = page.getByRole('navigation', { name: 'Atalhos' })
  await keys.getByRole('button', { name: 'Novo atalho' }).click()
  const sheet = page.getByRole('dialog', { name: 'Novo atalho' })
  await sheet.getByLabel('Endereço').fill('example.com/agenda')
  await sheet.getByLabel('Nome').fill('Agenda')
  await sheet.getByRole('button', { name: 'Criar atalho' }).click()
  await expect(keys.getByRole('link', { name: 'Agenda' })).toHaveAttribute(
    'href',
    'https://example.com/agenda',
  )

  await context.setOffline(false)
  await expect
    .poll(async () => (await links()).map((l) => [l.title, l.kind, Boolean(l.read_at), l.takeaway]), {
      timeout: 45_000,
    })
    .toEqual([
      ['Como ler melhor', 'read', true, 'Devagar rende mais.'],
      ['Guia de tipografia', 'read', false, ''],
      ['Agenda', 'shortcut', false, ''],
    ])

  await page.goto('/')
  await expect(
    page.getByRole('region', { name: 'Atalhos' }).getByRole('link', { name: 'Agenda' }),
  ).toBeVisible()
})
