import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, forgetScreens, isPhone, seed, signIn } from './support'

type Rest = Awaited<ReturnType<typeof api>>

/** Entra com três notas: uma com itens, uma que já tem uma tarefa e uma sem nada disso. */
async function openNotes(page: Page) {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const [plan, trip, taskId] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
  await seed(rest, 'tasks', { id: taskId, workspace_id, title: 'Reservar o hotel' })
  await seed(rest, 'notes', [
    {
      id: plan,
      workspace_id,
      title: 'Reforma do quarto',
      content: 'Medidas na parede.\n\n- [ ] Comprar a tinta amanhã\n- [ ] Medir a janela',
    },
    { id: trip, workspace_id, title: 'Viagem', content: `- [ ] [Reservar o hotel](tarefa:${taskId})` },
    { id: crypto.randomUUID(), workspace_id, title: 'Livros', content: 'Um por mês.' },
  ])
  await forgetScreens(page)
  await page.goto('/anotacoes')
  await expect(page.getByRole('region', { name: 'Mural' })).toBeVisible()
  return { rest, plan, trip, taskId }
}

const content = async (rest: Rest, id: string) =>
  (await rest<{ content: string }[]>(`notes?id=eq.${id}&select=content`))[0]?.content

test('Anotações: escrever na folha, abrir a página e continuar o texto', async ({ page }) => {
  const { rest } = await openNotes(page)
  const sheet = page.getByRole('textbox', { name: 'Escrever uma nota nova' })
  await sheet.click()
  await page.keyboard.type('Lista da feira')
  await page.keyboard.press('Enter')
  await page.keyboard.type('[] Banana')
  await page.keyboard.press('Control+Enter')

  const title = page.getByRole('link', { name: 'Lista da feira' }).last()
  await expect(title).toBeVisible()
  await expect(sheet).toHaveValue('')
  await title.click()
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue('Lista da feira')

  // Enter depois do último item cria outro; dois Enter saem da lista.
  await page.getByRole('textbox', { name: 'Conteúdo da anotação' }).getByText('Banana').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Peixe')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Ver [[Livr')
  await expect(page.getByRole('option', { name: /Livros/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Salvo · há/).first()).toBeAttached()

  const saved = async () =>
    (await rest<{ content: string }[]>('notes?title=eq.Lista da feira&select=content'))[0]?.content
  await expect.poll(saved).toMatch(/^- \[ \] Banana\n- \[ \] Peixe\n\nVer \[Livros\]\(nota:[0-9a-f-]+\)$/)
  await expect(
    page.getByRole('region', { name: 'Ligações' }).getByRole('link', { name: /Livros/ }),
  ).toBeVisible()

  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Concluir: Peixe' })).toBeVisible()
})

test('Anotações: o item vira tarefa e os dois lados andam juntos', async ({ page }) => {
  const { rest, plan, trip, taskId } = await openNotes(page)
  const loose = page.getByRole('region', { name: 'Em aberto só nas notas' })
  await expect(loose).toContainText('itens em aberto')
  await loose.getByRole('button', { name: /^Virar tarefa.*Comprar a tinta/ }).click()
  await expect(page.getByText('Virou tarefa para amanhã.')).toBeVisible()
  await expect(loose).toContainText('item em aberto')
  await expect.poll(() => content(rest, plan)).toMatch(/- \[ \] \[Comprar a tinta amanhã\]\(tarefa:/)

  // Marcar na nota conclui em Tarefas.
  await forgetScreens(page)
  await page.goto(`/anotacoes/${trip}`)
  await page.getByRole('checkbox', { name: 'Concluir a tarefa: Reservar o hotel' }).click()
  await expect(page.getByText('Tarefa concluída, aqui e em Tarefas.')).toBeVisible()
  const done = async () => (await rest(`tasks?id=eq.${taskId}&select=completed_at`))[0]?.completed_at
  await expect.poll(done).toBeTruthy()
  await expect.poll(() => content(rest, trip)).toBe(`- [x] [Reservar o hotel](tarefa:${taskId})`)

  // Concluir em Tarefas marca na nota.
  await forgetScreens(page)
  await page.goto('/tarefas')
  await page.getByRole('checkbox', { name: 'Concluir: Comprar a tinta', exact: true }).click()
  const bought = () => rest('tasks?title=eq.Comprar a tinta&completed_at=not.is.null&select=id')
  await expect.poll(async () => (await bought()).length).toBe(1)
  await forgetScreens(page)
  await page.goto(`/anotacoes/${plan}`)
  await expect(page.getByRole('checkbox', { name: /^Reabrir.*Comprar a tinta/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Concluir: Medir a janela' })).not.toBeChecked()
})

test('Anotações: a barra de formatação ocupa o lugar do menu no celular', async ({ page }) => {
  const { plan } = await openNotes(page)
  const menu = isPhone(page)
    ? page.getByRole('navigation', { name: 'Navegação', exact: true })
    : page.getByRole('navigation', { name: 'Seções' })
  await page.getByRole('link', { name: 'Reforma do quarto' }).last().click()
  await expect(page).toHaveURL(new RegExp(plan))
  const bar = page.getByRole('toolbar', { name: 'Formatação' })
  await expect(bar).toBeVisible()
  const box = await bar.boundingBox()
  const height = page.viewportSize()?.height ?? 0
  if (isPhone(page)) {
    await expect(menu).toBeHidden()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(height - 40)
  } else {
    await expect(menu).toBeVisible()
    expect(box?.y ?? height).toBeLessThan(height / 2)
  }
  await page.getByText('Medidas na parede.').click()
  await bar.getByRole('button', { name: 'Subtítulo' }).click()
  await expect(page.getByRole('heading', { name: 'Medidas na parede.' })).toBeVisible()

  await page.getByRole('link', { name: 'Anotações' }).last().click()
  await expect(page.getByRole('region', { name: 'Mural' })).toBeVisible()
  await expect(menu).toBeVisible()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(wide).toBeLessThanOrEqual(0)
})
