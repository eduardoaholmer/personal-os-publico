import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, isPhone, seed, signIn } from './support'

/** Abre a semana com os dados do servidor: o evento foi criado por fora, com o cache ainda novo. */
async function openWeek(page: Page, day: string) {
  // Uma página da mesma origem sem o app, que regravaria o cache logo depois da limpeza.
  await page.goto('/icons/icon-192.png')
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('personal-os')
        open.onerror = () => resolve(null)
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite')
          tx.objectStore('kv').clear()
          tx.oncomplete = () => {
            open.result.close()
            resolve(null)
          }
        }
      }),
  )
  await page.goto(`/agenda?dia=${day}`)
}

type Event = {
  title: string
  recurrence: string | null
  recurrence_skip: string[]
  recurrence_until: string | null
}

test('série: mudar só um dia e depois excluir os próximos', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  // Segunda, 4 jan 2027, 10h em São Paulo; toda segunda.
  await seed(rest, 'events', {
    id: crypto.randomUUID(),
    workspace_id: await firstWorkspace(rest),
    title: 'Inglês',
    starts_at: '2027-01-04T13:00:00Z',
    ends_at: '2027-01-04T14:00:00Z',
    recurrence: 'FREQ=WEEKLY;BYDAY=MO',
  })
  const events = () => rest<Event[]>('events?select=*&deleted_at=is.null&order=created_at')
  const item = page.getByRole('button', { name: /^Evento: Inglês/ })
  const form = page.getByRole('dialog', { name: 'Editar evento' })

  await openWeek(page, '2027-01-11')
  await item.click()
  await form.getByLabel('Nome do evento').fill('Prova de inglês')
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('button', { name: /^Evento: Prova de inglês/ })).toBeVisible()
  await expect(item).toHaveCount(0)
  await expect.poll(async () => (await events()).map((e) => e.recurrence_skip)).toEqual([['2027-01-11'], []])

  await page.goto('/agenda?dia=2027-01-18')
  await item.click()
  await form.getByRole('radio', { name: 'Este e os próximos' }).click()
  await form.getByRole('button', { name: 'Excluir' }).click()
  await expect(item).toHaveCount(0)
  await expect.poll(async () => (await events())[0]?.recurrence_until).toBe('2027-01-17')

  await page.goto('/agenda?dia=2027-01-04')
  await expect(item).toBeVisible()
})

test('arrastar uma ocorrência muda só ela', async ({ page }) => {
  test.skip(isPhone(page), 'arrastar na grade é do computador')
  await signIn(page)
  const rest = await api(page)
  await seed(rest, 'events', {
    id: crypto.randomUUID(),
    workspace_id: await firstWorkspace(rest),
    title: 'Corrida',
    starts_at: '2027-01-04T13:00:00Z',
    ends_at: '2027-01-04T14:00:00Z',
    recurrence: 'FREQ=DAILY',
  })
  await openWeek(page, '2027-01-13')
  const day = page.locator('[data-column="2027-01-13"]')
  const item = day.getByRole('button', { name: /^Evento: Corrida/ })
  await item.scrollIntoViewIfNeeded()
  const box = await item.boundingBox()
  if (!box) throw new Error('evento fora da tela')
  await page.mouse.move(box.x + 20, box.y + 5)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, box.y + 40, { steps: 5 })
  await page.mouse.move(box.x + 20, box.y + 5 + box.height, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByText(/^Só este evento foi para/)).toBeVisible()
  await expect(item).toHaveCount(1)
  await expect
    .poll(async () => (await rest<Event[]>('events?select=*&order=created_at')).map((e) => e.recurrence))
    .toEqual(['FREQ=DAILY', null])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect
    .poll(async () => (await rest<Event[]>('events?select=*&order=created_at'))[0]?.recurrence_skip)
    .toEqual([])
})

test('fechar o app no meio do envio não perde nem trava as mudanças', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  await seed(rest, 'events', {
    id: crypto.randomUUID(),
    workspace_id: await firstWorkspace(rest),
    title: 'Yoga',
    starts_at: '2027-01-04T13:00:00Z',
    ends_at: '2027-01-04T14:00:00Z',
    recurrence: 'FREQ=WEEKLY;BYDAY=MO',
  })
  const events = () => rest<Event[]>('events?select=*&deleted_at=is.null&order=created_at')
  const item = page.getByRole('button', { name: /^Evento: Yoga/ })
  const form = page.getByRole('dialog', { name: 'Editar evento' })
  await openWeek(page, '2027-01-11')
  await item.click()
  await form.getByLabel('Nome do evento').fill('Yoga na praia')

  // O servidor não responde à primeira gravação; a segunda (pular o dia) sai junto com ela.
  await page.route('**/rest/v1/events*', (route) =>
    ['POST', 'PATCH'].includes(route.request().method()) ? undefined : route.continue(),
  )
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('button', { name: /^Evento: Yoga na praia/ })).toBeVisible()
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(1500)
  await page.unroute('**/rest/v1/events*')
  await openWeek(page, '2027-01-18')
  await expect.poll(async () => (await events()).map((e) => e.recurrence_skip)).toEqual([['2027-01-11'], []])

  // E a fila continua andando.
  await item.click()
  await form.getByRole('button', { name: 'Excluir' }).click()
  await expect.poll(async () => (await events())[0]?.recurrence_skip).toEqual(['2027-01-11', '2027-01-18'])
})
