import { expect, test } from '@playwright/test'

import { api, firstWorkspace, isPhone, seed, signIn, waitForOfflineReady } from './support'

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

async function newProject(rest: Awaited<ReturnType<typeof api>>) {
  const workspaceId = await firstWorkspace(rest)
  const [projectId, milestoneId] = [crypto.randomUUID(), crypto.randomUUID()]
  await seed(rest, 'projects', { id: projectId, workspace_id: workspaceId, name: 'Site novo' })
  await seed(rest, 'milestones', {
    id: milestoneId,
    project_id: projectId,
    name: 'No ar',
    due_on: inDays(9),
  })
  return { projectId, milestoneId, workspaceId }
}

test('a dúvida anotada sem internet vira decisão, e a Revisão mostra o que falta', async ({
  page,
  context,
}) => {
  await signIn(page)
  const rest = await api(page)
  const { projectId } = await newProject(rest)
  type Row = { question: string; options: string[]; choice: string | null; reason: string }
  const saved = () =>
    rest<Row[]>('project_decisions?select=question,options,choice,reason&deleted_at=is.null&order=created_at')

  await page.goto(`/projetos/${projectId}?ver=decisoes`)
  await expect(page.getByText('Nenhuma decisão ainda')).toBeVisible()
  await waitForOfflineReady(page)
  await page.waitForTimeout(1500)
  await context.setOffline(true)

  const ask = page.getByRole('textbox', { name: 'Nova decisão' })
  await ask.fill('Onde hospedar?')
  await ask.press('Enter')
  const option = page.getByRole('textbox', { name: 'Nova opção' })
  await expect(option).toBeFocused()
  for (const name of ['Plano grátis', 'Servidor próprio']) {
    await option.fill(name)
    await option.press('Enter')
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Plano grátis', exact: true }).click()
  await page.getByRole('textbox', { name: 'Por quê? Opcional' }).fill('O site é leve.')
  await page.getByRole('button', { name: 'Decidir', exact: true }).click()
  const log = page.getByRole('region', { name: 'Decididas' })
  await expect(log.getByText('Em vez de: Servidor próprio')).toBeVisible()

  await ask.fill('Vai ter blog?')
  await ask.press('Enter')
  await option.fill('Depois do lançamento')
  await option.press('Enter')
  await expect(page.getByRole('button', { name: 'Depois do lançamento', exact: true })).toBeVisible()

  await context.setOffline(false)
  await expect.poll(saved, { timeout: 45_000 }).toEqual([
    {
      question: 'Onde hospedar?',
      options: ['Plano grátis', 'Servidor próprio'],
      choice: 'Plano grátis',
      reason: 'O site é leve.',
    },
    { question: 'Vai ter blog?', options: ['Depois do lançamento'], choice: null, reason: '' },
  ])

  // Na Revisão, um toque decide o mesmo registro.
  await page.goto('/revisao')
  const block = page.getByRole('region', { name: 'Decisões em aberto' })
  await expect(block.getByRole('heading', { level: 3 })).toHaveText(['Vai ter blog?'])
  await block.getByRole('button', { name: 'Depois do lançamento' }).click()
  await expect(block).toBeHidden()
  await expect.poll(async () => (await saved())[1]?.choice).toBe('Depois do lançamento')
  expect(await rest('tasks?select=id')).toEqual([])
})

test('nota, arquivo e link ficam no projeto; o arquivo só abre para quem é dono', async ({
  page,
  context,
}) => {
  await signIn(page)
  const rest = await api(page)
  const { projectId } = await newProject(rest)
  await page.goto(`/projetos/${projectId}?ver=documentos`)

  const files = page.getByRole('region', { name: 'Arquivos' })
  await page.getByLabel('Escolher arquivos').setInputFiles({
    name: 'Orçamento da pintora.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Site: três semanas.'),
  })
  await expect(files.getByRole('button', { name: /^Orçamento da pintora/ })).toBeVisible()
  const link = files.getByRole('link', { name: /(Abrir|Baixar) arquivo/ })
  await expect(link).toHaveAttribute('href', /token=/)
  const signed = String(await link.getAttribute('href'))
  expect(await (await fetch(signed)).text()).toBe('Site: três semanas.')
  // Sem a assinatura, o mesmo endereço não entrega nada.
  const { origin, pathname } = new URL(signed)
  expect((await fetch(`${origin}${pathname}`)).ok).toBe(false)
  expect((await fetch(`${origin}${pathname.replace('/sign/', '/public/')}`)).ok).toBe(false)

  const links = page.getByRole('region', { name: 'Links' })
  await links.getByRole('button', { name: 'Link', exact: true }).click()
  await links.getByLabel('Endereço do link').fill('https://example.com/prototipo')
  await links.getByLabel('Endereço do link').press('Enter')
  await expect(links.getByRole('link', { name: /Abrir link/ })).toHaveAttribute(
    'href',
    'https://example.com/prototipo',
  )

  await page.getByRole('region', { name: 'Notas' }).getByRole('button', { name: 'Nota', exact: true }).click()
  await page.waitForURL(/\/anotacoes\//)
  const title = page.getByRole('textbox', { name: /título/i })
  await title.fill('Conversa com a pintora')
  await expect
    .poll(async () => (await rest<{ title: string }[]>('notes?select=title'))[0]?.title)
    .toBe('Conversa com a pintora')
  await page.goto(`/projetos/${projectId}?ver=documentos`)
  await expect(
    page.getByRole('region', { name: 'Notas' }).getByRole('link', { name: /^Abrir nota.*Conversa/ }),
  ).toBeVisible()

  // Sem internet a lista continua, e o arquivo diz do que precisa.
  await waitForOfflineReady(page)
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await expect(files.getByText('Este arquivo precisa de internet.')).toBeVisible()
  await page.reload()
  await expect(files.getByRole('button', { name: /^Orçamento da pintora/ })).toBeVisible()
  await context.setOffline(false)
})

test('o roadmap compara com o ritmo, e arrastar o marco muda a data', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const { projectId, milestoneId, workspaceId } = await newProject(rest)
  await seed(
    rest,
    'tasks',
    [-15, -9, -3, null, null, null].map((done, i) => ({
      title: `Tarefa ${i}`,
      workspace_id: workspaceId,
      project_id: projectId,
      milestone_id: milestoneId,
      created_at: `${inDays(-20)}T12:00:00Z`,
      status: done === null ? 'todo' : 'done',
      completed_at: done === null ? null : `${inDays(done)}T12:00:00Z`,
    })),
  )

  await page.goto(`/projetos/${projectId}?ver=roadmap`)
  const road = page.getByRole('region', { name: 'Roadmap' })
  await expect(road.getByText(/No seu ritmo, passa \d+ dias/)).toBeVisible()
  const dueOn = async () =>
    (await rest<{ due_on: string }[]>(`milestones?select=due_on&id=eq.${milestoneId}`))[0]?.due_on
  expect(await dueOn()).toBe(inDays(9))

  if (!isPhone(page)) {
    const pin = road.getByRole('button', { name: /^No ar \d/ })
    const box = await pin.boundingBox()
    if (!box) throw new Error('O marco não está na tela.')
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 120, y, { steps: 6 })
    await page.mouse.up()
    await expect.poll(dueOn).not.toBe(inDays(9))
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect.poll(dueOn).toBe(inDays(9))
  }
  await road.getByRole('button', { name: /Mudar para/ }).click()
  await expect(road.getByText(/Cabe/)).toBeVisible()
  await expect.poll(dueOn).not.toBe(inDays(9))
})
