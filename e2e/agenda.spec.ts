import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'

import { api, firstWorkspace, isPhone, seed, signIn } from './support'

/** Hoje em São Paulo (fuso padrão do perfil), em YYYY-MM-DD. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }

/** As funções não sobem na CI: o Google é simulado na rede do navegador. */
async function fakeGoogle(page: Page) {
  await page.route('**/rest/v1/rpc/google_calendar_status', (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ json: { connected: true, email: 'ana@gmail.test', status: 'ok' }, headers: CORS }),
  )
  await page.route('**/functions/v1/google-calendar', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const body = route.request().postDataJSON() as { action: string }
    const day = today()
    return route.fulfill({
      headers: CORS,
      json:
        body.action === 'calendars'
          ? { calendars: [{ id: 'fam', name: 'Família', color: '#9fe1e7', primary: false, writable: true }] }
          : {
              partial: false,
              events: [
                {
                  id: 'g1',
                  calendarId: 'fam',
                  title: 'Aniversário da Bia',
                  allDay: true,
                  start: day,
                  end: day,
                  location: '',
                  color: '#9fe1e7',
                  htmlLink: 'https://www.google.com/calendar/event?eid=g1',
                },
              ],
            },
    })
  })
}

test('o calendário mostra o Google e passa no axe', async ({ page }) => {
  await signIn(page)
  await fakeGoogle(page)
  await page.goto('/agenda')

  const chip = page.getByRole('button', { name: 'Google, dia inteiro: Aniversário da Bia' })
  await expect(chip).toBeVisible()
  await chip.click()
  await expect(page.getByRole('dialog', { name: 'Google Agenda' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir no Google' })).toHaveAttribute(
    'href',
    'https://www.google.com/calendar/event?eid=g1',
  )
  await page.keyboard.press('Escape')

  if (isPhone(page))
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Agenda' })).toBeVisible()
  else await expect(page.getByRole('region', { name: 'Semana', exact: true })).toBeVisible()

  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const serious = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => v.id)
  expect(serious).toEqual([])
})

test('Preferências mostram as agendas do Google', async ({ page }) => {
  await signIn(page)
  await fakeGoogle(page)
  await page.goto('/preferencias')
  const section = page.getByRole('region', { name: 'Google Agenda' })
  await expect(section.getByText('✓ Conectado como ana@gmail.test')).toBeVisible()
  await expect(section.getByRole('checkbox', { name: 'Família' })).toBeChecked()
})

test('o painel da tarefa põe a tarefa na agenda', async ({ page }) => {
  await signIn(page)
  await fakeGoogle(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  const id = crypto.randomUUID()
  const due = new Date(Date.now() + 2 * 3_600_000).toISOString()
  await seed(rest, 'tasks', {
    id,
    workspace_id: workspace,
    title: 'Ligar para o banco',
    due_at: due,
    has_time: true,
  })

  await page.goto(`/tarefas?tarefa=${id}`)
  const row = page.getByRole('group', { name: 'Na agenda' })
  await row.getByRole('button', { name: 'Pôr na agenda' }).click()
  // Sem conta Google no banco local, o gatilho não cria vínculo: a linha fica enviando.
  await expect(row.getByText('Enviando para a agenda…')).toBeVisible()
})

test('arrastar põe horário na tarefa e move o evento', async ({ page }) => {
  test.skip(isPhone(page), 'No celular o horário muda no painel do item')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  // Um dia fixo do futuro: a semana inteira existe e nada depende da hora do teste.
  const day = '2027-03-10'
  await seed(rest, 'tasks', { id: crypto.randomUUID(), workspace_id: workspace, title: 'Ideia solta' })
  await seed(rest, 'events', {
    id: crypto.randomUUID(),
    workspace_id: workspace,
    title: 'Dentista',
    starts_at: `${day}T13:00:00.000Z`,
    ends_at: `${day}T14:30:00.000Z`,
  })
  await page.goto(`/agenda?dia=${day}`)
  const week = page.getByRole('region', { name: 'Semana', exact: true })
  const dentist = week.getByRole('button', { name: /^Evento: Dentista/ })
  await expect(dentist).toHaveAccessibleName('Evento: Dentista 10:00 a 11:30')

  /** O ponto da grade num dia e numa hora. */
  async function spot(date: string, hour: number) {
    const column = page.locator(`[data-column="${date}"]`)
    const box = await column.boundingBox()
    if (!box) throw new Error('coluna fora da tela')
    const from = Number(await column.getAttribute('data-from'))
    return { x: box.x + box.width / 2, y: box.y + (hour - from) * 48 }
  }
  async function drag(a: { x: number; y: number }, b: { x: number; y: number }) {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(a.x + 4, a.y - 8, { steps: 3 })
    await page.mouse.move(b.x, b.y, { steps: 8 })
    await page.mouse.up()
  }
  async function grab(item: Locator) {
    const box = await item.boundingBox()
    if (!box) throw new Error('item fora da tela')
    return { x: box.x + box.width / 2, y: box.y + 4 }
  }

  // Da bandeja para a grade.
  await drag(
    await grab(
      page.getByRole('region', { name: 'Para encaixar' }).getByRole('button', { name: 'Ideia solta' }),
    ),
    await spot('2027-03-09', 9),
  )
  await expect(week.getByRole('button', { name: 'Tarefa: Ideia solta 9:00' })).toBeVisible()

  // De um dia para o outro, com "Desfazer".
  const to = await spot('2027-03-11', 14)
  await drag(await grab(dentist), { x: to.x, y: to.y + 4 })
  await expect(dentist).toHaveAccessibleName('Evento: Dentista 14:00 a 15:30')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).last().click()
  await expect(dentist).toHaveAccessibleName('Evento: Dentista 10:00 a 11:30')

  // Esticar pela borda de baixo muda a duração.
  await dentist.hover()
  const edge = await page.locator('[data-resize]').boundingBox()
  if (!edge) throw new Error('sem borda para esticar')
  const from = { x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 }
  await drag(from, { x: from.x, y: from.y + 48 })
  await expect(dentist).toHaveAccessibleName('Evento: Dentista 10:00 a 12:30')
  await expect(page.getByText(/^Agora dura 2h30/)).toBeVisible()
})

test('marcar algo num vão e mudar no mesmo cartão', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  await page.goto('/agenda?dia=2027-03-10')
  await page.getByRole('button', { name: '14h livres às 8:00. Marcar algo' }).click()
  const fresh = page.getByRole('dialog', { name: 'Novo evento, 14h livres' })
  await fresh.getByLabel('Nome do evento').fill('Cinema')
  await fresh.getByRole('button', { name: '2h', exact: true }).click()
  await fresh.getByRole('button', { name: 'Criar evento' }).click()

  const item = page.getByRole('button', { name: /^Evento: Cinema/ })
  await expect(item).toHaveAccessibleName(/8:00 (a|Até) 10:00/)
  await item.click()
  const card = page.getByRole('dialog', { name: 'Editar evento' })
  await card.getByLabel('Local').fill('Centro')
  await card.getByLabel('Começa').fill('19:30')
  await card.getByRole('button', { name: 'Fechar' }).click()
  await expect(item).toHaveAccessibleName(/19:30 (a|Até) 21:30/)
  await expect(item).toBeFocused()
  await expect
    .poll(() => rest('events?select=title,location,starts_at,ends_at'))
    .toEqual([
      {
        title: 'Cinema',
        location: 'Centro',
        starts_at: '2027-03-10T22:30:00+00:00',
        ends_at: '2027-03-11T00:30:00+00:00',
      },
    ])
})
