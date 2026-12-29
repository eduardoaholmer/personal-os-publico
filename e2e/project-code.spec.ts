import { randomUUID } from 'node:crypto'

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { claudeTools, connectClaude } from './claude'
import { fakeGitHub, states } from './github'
import { api, firstWorkspace, isPhone, seed, signIn } from './support'

test('liga o GitHub, acompanha o PR até o ar e conclui a tarefa', async ({ page }) => {
  const github = await fakeGitHub(page)
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const [project, task] = [randomUUID(), randomUUID()]
  await seed(rest, 'projects', {
    id: project,
    workspace_id,
    name: 'Loja de pôsteres',
    links: [{ label: 'Código', url: 'https://github.com/ana/loja' }],
  })
  await seed(rest, 'tasks', {
    id: task,
    workspace_id,
    project_id: project,
    title: 'Ver a obra',
    status: 'doing',
  })
  const code = `/projetos/${project}?ver=codigo`

  await test.step('conecta uma vez só e escolhe o repositório', async () => {
    await page.goto(code)
    await page.getByRole('button', { name: 'Conectar o GitHub' }).click()
    // O registro e a escolha dos repositórios acontecem no GitHub; a volta é para o projeto.
    await expect(page.getByRole('heading', { name: 'Qual é o repositório deste projeto?' })).toBeVisible()
    await expect(page).toHaveURL(code)
    await page.getByRole('button', { name: /ana\/loja.*É o link que já está neste projeto/ }).click()
    await expect(page.getByRole('heading', { name: /^No ar desde/ })).toBeVisible()
    await expect(page.getByText('Abre a vitrine')).toBeVisible()
  })

  await test.step('liga a tarefa ao PR', async () => {
    await page.getByRole('button', { name: /PR 12 Obra em tela cheia/ }).click()
    const card = page.getByRole('dialog')
    await expect(card.getByRole('list', { name: 'Testes' }).getByRole('listitem')).toHaveCount(2)
    await expect(card.getByRole('link', { name: /Abrir no GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/ana/loja/pull/12',
    )
    await card.getByLabel('Tarefa ligada').selectOption({ label: 'Ver a obra' })
    await expect.poll(() => rest(`tasks?select=pull_number&id=eq.${task}`)).toEqual([{ pull_number: 12 }])
    await page.goto(`/projetos/${project}`)
    await expect(page.getByText('PR 12, 2 testes passaram')).toBeVisible()
  })

  await test.step('o PR foi ao ar: pergunta, e só conclui com a resposta', async () => {
    await github.move(states.shipped())
    await page.goto(code)
    // Quem lê o banco é a tela; o que estava guardado no aparelho aparece antes.
    await expect(page.getByRole('heading', { name: 'A última publicação falhou' })).toBeVisible()
    await expect(page.getByText(/O PR 12 foi ao ar .* está pronta\?/)).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join('\n')}`)).toEqual([])
    expect(await rest(`tasks?select=status&id=eq.${task}`)).toEqual([{ status: 'doing' }])
    await page.getByRole('button', { name: 'Concluir', exact: true }).click()
    await expect(page.getByText('Concluída: Ver a obra')).toBeVisible()
    await expect.poll(() => rest(`tasks?select=status&id=eq.${task}`)).toEqual([{ status: 'done' }])
  })

  await test.step('a publicação que falhou avisa em Projetos e no Dashboard', async () => {
    await page.goto('/projetos')
    await expect(page.getByText('! Não publicou')).toBeVisible()
    await page.goto('/')
    await page.getByRole('button', { name: 'Ver: Loja de pôsteres não publicou' }).click()
    await expect(page).toHaveURL(code)
    await expect(page.getByRole('link', { name: /Ver o erro/ }).first()).toBeVisible()
  })

  if (!isPhone(page))
    await test.step('o Claude vê o que está no ar, sem ver mais do que o app', async () => {
      const { access_token } = await connectClaude(page)
      const { codigo } = await claudeTools(access_token).use<{ codigo: unknown }>('ver_projeto', {
        projeto: 'Loja de pôsteres',
      })
      expect(codigo).toMatchObject({
        repositorio: 'ana/loja',
        ultima_publicacao: 'falhou',
        ultimos_commits: [
          { titulo: 'Troca o frete' },
          { titulo: 'Obra inteira' },
          { titulo: 'Abre a vitrine' },
        ],
      })
    })

  await test.step('desconecta nas Preferências e liga de novo pelo projeto', async () => {
    await page.goto('/preferencias')
    const card = page.getByRole('region', { name: 'GitHub' })
    await expect(card.getByText('✓ Conectado como ana')).toBeVisible()
    await expect(card.getByRole('link', { name: /Loja de pôsteres/ })).toBeVisible()
    await card.getByRole('button', { name: 'Desconectar' }).click()
    await expect(card.getByRole('button', { name: 'Conectar o GitHub' })).toBeVisible()
    await page.goto(code)
    await page.getByRole('button', { name: 'Ligar de novo' }).click()
    await expect(page.getByRole('heading', { name: 'A última publicação falhou' })).toBeVisible()
  })
})
