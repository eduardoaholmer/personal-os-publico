import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { api, firstWorkspace, seed, signIn, waitForOfflineReady } from './support'

const ORIGIN = 'http://localhost:5190'
const TASK = () => crypto.randomUUID()

test('os dois lembretes ficam na tarefa e os campos passam no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const id = TASK()
  await seed(rest, 'tasks', {
    id,
    workspace_id: await firstWorkspace(rest),
    title: 'Ligar para o banco',
    due_at: new Date(Date.now() + 86_400_000).toISOString(),
    has_time: true,
  })
  await page.goto(`/tarefas?tarefa=${id}`)
  await page.getByLabel('Lembrete', { exact: true }).selectOption('30 minutos antes')
  await page.getByLabel('Segundo lembrete').selectOption('5 minutos antes')
  await expect
    .poll(async () => {
      const [task] = await rest<{ remind_before: number; remind_before_2: number }[]>(`tasks?id=eq.${id}`)
      return [task?.remind_before, task?.remind_before_2]
    })
    .toEqual([30, 5])

  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(
    result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id),
  ).toEqual([])
})

test('o aviso aparece no aparelho e o toque abre o item', async ({ page, context }) => {
  await context.grantPermissions(['notifications'], { origin: ORIGIN })
  await signIn(page)
  await waitForOfflineReady(page)
  const rest = await api(page)
  const id = TASK()
  await seed(rest, 'tasks', { id, workspace_id: await firstWorkspace(rest), title: 'Pagar o boleto' })

  // Entrega a mensagem ao service worker como o serviço de push faria.
  const cdp = await context.newCDPSession(page)
  const registered = new Promise<string>((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const found = registrations.find((r) => r.scopeURL.startsWith(ORIGIN))
      if (found) resolve(found.registrationId)
    })
  })
  await cdp.send('ServiceWorker.enable')
  const message = {
    title: 'Pagar o boleto',
    body: 'Tarefa · hoje às 14:00',
    url: `/tarefas?tarefa=${id}`,
    tag: id,
  }
  const registrationId = await registered
  for (let i = 0; i < 2; i++)
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: ORIGIN,
      registrationId,
      data: JSON.stringify(message),
    })

  const shown = () =>
    page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      return (await registration.getNotifications()).map((n) => `${n.title} | ${n.body}`)
    })
  // Duas entregas do mesmo item: um aviso só.
  await expect.poll(shown).toEqual(['Pagar o boleto | Tarefa · hoje às 14:00'])

  const worker = context.serviceWorkers().find((w) => w.url().startsWith(ORIGIN))
  if (!worker) throw new Error('service worker não encontrado')
  await worker.evaluate(async () => {
    const scope = globalThis as unknown as {
      registration: ServiceWorkerRegistration
      dispatchEvent: (event: Event) => void
      NotificationEvent: new (type: string, init: { notification: Notification }) => Event
    }
    const [notification] = await scope.registration.getNotifications()
    if (notification) scope.dispatchEvent(new scope.NotificationEvent('notificationclick', { notification }))
  })
  await expect(page).toHaveURL(new RegExp(`tarefa=${id}`))
  await expect(page.getByLabel('Título')).toHaveValue('Pagar o boleto')
})
