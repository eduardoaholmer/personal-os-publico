import { expect, type Locator, type Page, test } from '@playwright/test'

import { api, signIn, waitForOfflineReady } from './support'

type Course = { name: string; lessons: { title: string; module: string; done_at: string | null }[] }
type Session = { completed: boolean; finished_at: string | null }

/** Arrasta o botão até o fim da barra, como um dedo. */
async function slide(page: Page, knob: Locator) {
  const from = await knob.boundingBox()
  const track = await knob.locator('..').boundingBox()
  if (!from || !track) throw new Error('A barra de deslizar não está na tela.')
  const y = from.y + from.height / 2
  await page.mouse.move(from.x + from.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width / 2, y, { steps: 6 })
  await page.mouse.move(track.x + track.width - 4, y, { steps: 6 })
  await page.mouse.up()
}

test('da lista colada à aula concluída, também sem internet', async ({ page, context }) => {
  await signIn(page)
  const rest = await api(page)
  const course = async () => (await rest<Course[]>('study_courses?select=name,lessons&deleted_at=is.null'))[0]
  const done = async () => (await course())?.lessons.filter((l) => l.done_at).length
  const sessions = () =>
    rest<Session[]>('study_sessions?select=completed,finished_at&deleted_at=is.null&order=started_at')

  await page.goto('/estudos')
  await page.getByRole('button', { name: 'Criar curso' }).click()
  const form = page.getByRole('dialog', { name: 'Novo curso' })
  await form.getByLabel('Nome').fill('Lógica')
  await form
    .getByLabel('Aulas, uma por linha')
    .fill('Repetição:\n1. O laço while (12:30)\n2. O laço for (08:10)\nListas:\n3. Fatiar')
  await expect(form.getByText('2 módulos, 3 aulas')).toBeVisible()
  await form.getByRole('button', { name: 'Criar curso' }).click()

  const hero = page.getByRole('region', { name: 'O que estudar' })
  await expect(hero.getByText('O laço while')).toBeVisible()
  await expect.poll(async () => (await course())?.lessons.map((l) => l.title)).toHaveLength(3)

  // Metade do caminho não conclui; até o fim, sim.
  await hero.getByRole('button', { name: 'Estudar agora' }).click()
  const clock = page.getByRole('region', { name: 'Cronômetro' })
  await expect(clock.getByText('contando')).toBeVisible()
  await slide(page, clock.getByRole('button', { name: 'Deslize para concluir' }))
  const result = page.getByRole('region', { name: 'Resultado' })
  await expect(result.getByText('Mais uma feita.')).toBeVisible()
  await expect.poll(done).toBe(1)
  await expect.poll(async () => (await sessions())[0]?.completed).toBe(true)
  await result.getByRole('button', { name: 'Encerrar' }).click()

  await waitForOfflineReady(page)
  await expect(hero.getByText('O laço for')).toBeVisible()
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await hero.getByRole('button', { name: 'Estudar agora' }).click()
  await expect(clock.getByText('contando')).toBeVisible()
  await page.waitForTimeout(1500)
  // Fechar e abrir o app não para a contagem.
  await page.reload()
  await expect(clock.getByText('O laço for')).toBeVisible()
  await clock.getByRole('button', { name: 'Deslize para concluir' }).press('Enter')
  await expect(result.getByText('Módulo inteiro feito.')).toBeVisible()

  await context.setOffline(false)
  await expect.poll(done, { timeout: 45_000 }).toBe(2)
  await expect.poll(async () => (await sessions()).map((s) => s.completed)).toEqual([true, true])
})

test('o bloco de estudo aparece no calendário, e a prova nas tarefas', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  await page.goto('/estudos?editar=novo')
  const form = page.getByRole('dialog', { name: 'Novo curso' })
  await form.getByLabel('Nome').fill('Banco de dados')
  await form.getByRole('button', { name: 'Criar curso' }).click()
  const hero = page.getByRole('region', { name: 'O que estudar' })
  await expect(hero.getByText('Este curso ainda não tem lista de aulas.')).toBeVisible()

  await hero.getByRole('button', { name: /Marcar bloco/ }).click()
  await page
    .getByRole('dialog', { name: 'Novo evento' })
    .getByRole('button', { name: 'Criar evento' })
    .click()
  const blocks = hero.getByRole('list', { name: 'Próximos blocos de estudo' })
  await blocks.getByRole('link', { name: /Banco de dados/ }).click()
  const event = page.getByRole('dialog', { name: 'Editar evento' })
  await expect(event.getByLabel('Nome do evento')).toHaveValue('Estudar Banco de dados')
  await expect(event.getByLabel('Curso')).toHaveValue(/.+/)

  await page.goto('/estudos')
  await page
    .getByRole('region', { name: 'Cursos' })
    .getByRole('button', { name: /Banco de dados/ })
    .click()
  await page
    .getByRole('dialog', { name: 'Banco de dados' })
    .getByRole('button', { name: 'Adicionar' })
    .click()
  const exam = page.getByRole('dialog', { name: 'Prova ou entrega' })
  await exam.getByLabel('O que é').fill('Prova 1')
  await exam.getByRole('button', { name: 'Adicionar' }).click()
  await expect
    .poll(
      async () =>
        (await rest<{ course_id: string }[]>('tasks?select=course_id&title=eq.Prova 1'))[0]?.course_id,
    )
    .toBeTruthy()
  await page.goto('/tarefas')
  await expect(page.getByText('Prova 1').first()).toBeVisible()
})
