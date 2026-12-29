import { expect, test } from '@playwright/test'

import { api, firstWorkspace, isPhone, openCapture, seed, signIn, waitForOfflineReady } from './support'

test('entrar → capturar tarefa → ver no dashboard → concluir', async ({ page }) => {
  await signIn(page)
  const capture = await openCapture(page)
  // Logo depois do primeiro acesso os espaços padrão ainda estão sendo criados.
  await expect(capture.getByText('Sem # vai para')).toBeVisible()
  await capture.getByRole('textbox').fill('Pagar o condomínio hoje !alta')
  await capture.getByRole('textbox').press('Enter')
  await expect(page.getByText('Tarefa criada')).toBeVisible()

  const tasks = page.getByRole('region', { name: 'Tarefas' })
  await expect(tasks.getByText('Pagar o condomínio')).toBeVisible()
  await expect(tasks.getByText('↑ Alta')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Agora' })).toContainText('0 de 1')
  await tasks.getByRole('checkbox', { name: 'Concluir: Pagar o condomínio' }).click()
  await expect(page.getByText('Tarefa concluída.', { exact: true })).toBeVisible()
  await expect(tasks.getByRole('checkbox', { name: 'Reabrir: Pagar o condomínio' })).toBeChecked()
  await expect(page.getByRole('region', { name: 'Agora' })).toContainText('Tudo feito por hoje.')

  const rest = await api(page)
  await expect
    .poll(async () => rest(`tasks?title=eq.Pagar o condomínio&select=status,priority`))
    .toEqual([{ status: 'done', priority: 'high' }])
})

test('dashboard: a ordem dos blocos fica salva, e o "Agora" continua no topo', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  await seed(rest, 'tasks', { id: crypto.randomUUID(), workspace_id: workspace, title: 'Ler o contrato' })
  await page.reload()
  const blocks = page.locator('[data-widget]')
  const order = () => blocks.evaluateAll((all) => all.map((block) => block.getAttribute('data-widget')))
  await expect.poll(order).toEqual(['tarefas', 'projetos', 'notas'])

  await page.getByRole('button', { name: 'Editar blocos' }).click()
  const panel = page.getByRole('dialog', { name: 'Editar blocos' })
  await panel.getByRole('button', { name: 'Subir Notas recentes' }).click()
  await panel.getByRole('button', { name: 'Esconder Projetos' }).click()
  await expect.poll(order).toEqual(['tarefas', 'notas'])
  await panel.getByRole('button', { name: 'Subir Notas recentes' }).click()
  // A ordem salva guarda também os blocos que ainda não têm o que mostrar.
  await expect
    .poll(async () => {
      const [row] = (await rest('widget_layouts?select=widgets')) as Array<{
        widgets: Array<{ id: string; hidden: boolean }>
      }>
      return row?.widgets.map((w) => (w.hidden ? `${w.id} (escondido)` : w.id))
    })
    .toEqual([
      'tarefas',
      'olhar',
      'habitos',
      'refeicoes',
      'treino',
      'notas',
      'estudos',
      'projetos (escondido)',
      'ideias',
      'leituras',
      'atalhos',
    ])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Editar blocos' })).toBeFocused()

  await page.reload()
  await expect.poll(order).toEqual(['tarefas', 'notas'])
  const [now, first] = await Promise.all([
    page.getByRole('region', { name: 'Agora' }).boundingBox(),
    blocks.first().boundingBox(),
  ])
  expect(now?.y).toBeLessThan(first?.y ?? 0)
})

test('captura offline → sincroniza ao voltar a rede, sem duplicar', async ({ page, context }) => {
  await signIn(page)
  await waitForOfflineReady(page)
  // O cache das telas vai para o aparelho em até 1 s.
  await page.waitForTimeout(1500)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Você está offline.')).toBeVisible()
  const capture = await openCapture(page)
  await capture.getByRole('textbox').fill('Comprar pão hoje')
  // Logo depois de recarregar, os espaços ainda estão saindo do cache e o Enter não vale.
  await expect(capture.getByRole('button', { name: 'Salvar no aparelho' })).toBeEnabled()
  await capture.getByRole('textbox').press('Enter')
  await expect(page.getByText('Salvo no aparelho.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tarefas' }).getByText('Comprar pão')).toBeVisible()
  await expect(page.getByRole('button', { name: '1 na fila ▾' })).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Tudo sincronizado').filter({ visible: true }).first()).toBeVisible()
  const rest = await api(page)
  await expect.poll(async () => (await rest('tasks?title=eq.Comprar pão&select=id')).length).toBe(1)
})

test('recarregar mostra o que mudou em outro aparelho, e o estado da sincronização fica à vista', async ({
  page,
}) => {
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  await waitForOfflineReady(page)
  // A leitura desta tela acabou de ir para o aparelho.
  await page.waitForTimeout(1500)
  await seed(rest, 'tasks', { id: crypto.randomUUID(), workspace_id: workspace, title: 'Veio do celular' })
  await page.reload()
  await page
    .getByRole('region', { name: 'Tarefas' })
    .getByRole('tab', { name: /^Todas/ })
    .click()
  await expect(page.getByText('Veio do celular').first()).toBeVisible({ timeout: 5000 })

  for (const width of [375, 768, 1023, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.getByText('Tudo sincronizado').filter({ visible: true })).toHaveCount(1)
  }
})

test('Kanban por teclado: Espaço pega, seta muda de coluna, Espaço solta', async ({ page }) => {
  test.skip(isPhone(page), 'No celular o quadro usa abas, com um botão para a coluna seguinte')
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  const projectId = crypto.randomUUID()
  const taskId = crypto.randomUUID()
  await seed(rest, 'projects', { id: projectId, workspace_id: workspace, name: 'Site novo' })
  await seed(rest, 'tasks', {
    id: taskId,
    workspace_id: workspace,
    project_id: projectId,
    title: 'Escrever a home',
  })

  await page.goto(`/projetos/${projectId}`)
  const handle = page.getByRole('button', { name: 'Mover “Escrever a home”' })
  await handle.focus()
  // Cada tecla espera o anúncio do leitor de tela, como uma pessoa faria.
  // As aspas separam o anúncio do aviso "Foi para Em andamento", que também cita a tarefa.
  const live = page.getByRole('status').filter({ hasText: '“Escrever a home”' })
  await page.keyboard.press('Space')
  await expect(live).toContainText('em A fazer')
  // O dnd-kit mede as colunas logo depois de pegar; uma pessoa nunca aperta a seta no mesmo instante.
  await page.waitForTimeout(400)
  await page.keyboard.press('ArrowRight')
  await expect(live).toContainText('em Em andamento')
  await page.keyboard.press('Space')
  await expect(live).toContainText('solto em Em andamento')
  await expect(
    page.getByRole('region', { name: 'Em andamento, 1 tarefa' }).getByText('Escrever a home'),
  ).toBeVisible()
  await expect.poll(async () => rest(`tasks?id=eq.${taskId}&select=status`)).toEqual([{ status: 'doing' }])
})
