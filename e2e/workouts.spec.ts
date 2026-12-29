import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, seed, signIn, waitForOfflineReady } from './support'

type Session = {
  finished_at: string | null
  notes: string
  entries: { exercise: string; n: number; reps: number; kg: number }[]
}

/** O botão principal ignora um toque dado logo depois de mudar de sentido. */
async function press(page: Page, name: string) {
  const button = page.getByRole('button', { name })
  await expect(button).toBeVisible()
  await page.waitForTimeout(450)
  await button.click()
}

test('treino inteiro sem internet: fecha o app no meio, continua e sincroniza ao voltar', async ({
  page,
  context,
}) => {
  await signIn(page)
  const rest = await api(page)
  const exercise = (id: string, name: string, sets: number, kg: number) => ({
    id,
    name,
    muscle: '',
    sets,
    reps: 10,
    kg,
    rest: 60,
  })
  await seed(rest, 'workouts', {
    id: crypto.randomUUID(),
    workspace_id: await firstWorkspace(rest),
    name: 'Treino A',
    exercises: [exercise('e1', 'Agachamento', 2, 40), exercise('e2', 'Prancha', 1, 0)],
  })
  await waitForOfflineReady(page)
  await page.goto('/treinos')
  // A primeira busca pode ter vindo do cache de antes da ficha existir.
  await expect(async () => {
    await page.reload()
    await expect(page.getByRole('list', { name: 'Exercícios de Treino A' })).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 45_000 })
  await page.waitForTimeout(1500)

  await context.setOffline(true)
  // O botão desliza; com o teclado, basta o Enter.
  await page.getByRole('button', { name: 'Deslize para começar' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Agachamento' })).toBeVisible()
  await page.getByRole('button', { name: 'Mais 2 kg' }).click()
  await page.getByRole('button', { name: 'Concluir série 1' }).click()
  await expect(page.getByRole('img', { name: /^Descanso: / })).toBeVisible()
  await expect(page.getByText(/Offline/).first()).toBeVisible()

  // O cache das telas é guardado a cada segundo; depois, o app é fechado e reaberto sem rede.
  await page.waitForTimeout(1500)
  await page.reload()
  // O descanso continua de onde estava, sem os botões da série.
  await expect(page.getByRole('img', { name: /^Descanso: / })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Corrigir série 1, feita: 10 × 42' })).toBeVisible()
  await press(page, 'Começar série 2')
  await press(page, 'Concluir série 2')
  // Acabou o exercício: o app já mostra o próximo.
  await expect(page.getByRole('heading', { name: 'Prancha' })).toBeVisible()
  await press(page, 'Começar série 1')
  await press(page, 'Concluir série 1')
  await expect(page.getByRole('heading', { name: 'Treino completo' })).toBeVisible()
  await page.getByRole('button', { name: 'Anotar observação' }).click()
  await page.getByRole('textbox', { name: 'Observação' }).fill('Banco na altura 4')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await page.getByRole('button', { name: 'Deslize para encerrar' }).press('Enter')
  await expect(page.getByText('Treinos feitos')).toBeVisible()

  await context.setOffline(false)
  const sessions = () => rest<Session[]>('workout_sessions?select=*')
  await expect
    .poll(async () => (await sessions())[0]?.finished_at ?? null, { timeout: 20_000 })
    .not.toBeNull()
  const saved = await sessions()
  expect(saved).toHaveLength(1)
  expect(saved[0]?.notes).toBe('Banco na altura 4')
  expect(saved[0]?.entries.map((e) => [e.exercise, e.n, e.reps, e.kg])).toEqual([
    ['e1', 1, 10, 42],
    ['e1', 2, 10, 42],
    ['e2', 1, 10, 0],
  ])
  await expect
    .poll(
      async () =>
        (await rest<{ exercises: { kg: number }[] }[]>('workouts?select=exercises'))[0]?.exercises[0]?.kg,
    )
    .toBe(42)
  await expect(page.getByText('Este treino mudou em dois aparelhos')).toHaveCount(0)
})

test('a primeira ficha nasce de linhas escritas, e a carga sobe com um toque', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  await page.goto('/treinos')
  await page.getByLabel('Exercícios, um por linha').fill('Supino reto 2x8 40kg\nFlexão de braço 3x15')
  await expect(page.getByText('2 exercícios, 5 séries')).toBeVisible()
  await page.getByRole('button', { name: 'Criar ficha' }).click()
  const list = page.getByRole('list', { name: 'Exercícios de Treino A' })
  await expect(list.getByRole('button', { name: 'Supino reto 2 × 8 · 40 kg' })).toBeVisible()

  type Workout = { id: string; workspace_id: string; exercises: { id: string; name: string; kg: number }[] }
  const workouts = () => rest<Workout[]>('workouts?select=*')
  await expect.poll(async () => (await workouts()).length).toBe(1)
  const [workout] = await workouts()
  if (!workout) throw new Error('sem ficha')
  const press = workout.exercises[0]
  for (const ago of [2, 5]) {
    const start = Date.now() - ago * 86_400_000
    await seed(rest, 'workout_sessions', {
      id: crypto.randomUUID(),
      workspace_id: workout.workspace_id,
      workout_id: workout.id,
      name: 'Treino A',
      plan: workout.exercises,
      entries: [1, 2].map((n) => ({
        exercise: press?.id,
        name: press?.name,
        n,
        reps: 8,
        kg: 40,
        at: new Date(start + n * 60_000).toISOString(),
      })),
      started_at: new Date(start).toISOString(),
      finished_at: new Date(start + 1_800_000).toISOString(),
    })
  }
  const raise = page.getByRole('button', { name: 'Subir Supino reto para 42 kg' }).first()
  await expect(async () => {
    await page.reload()
    await expect(raise).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 45_000 })
  expect((await workouts())[0]?.exercises[0]?.kg).toBe(40)
  await raise.click()
  await expect.poll(async () => (await workouts())[0]?.exercises[0]?.kg).toBe(42)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(async () => (await workouts())[0]?.exercises[0]?.kg).toBe(40)
})
