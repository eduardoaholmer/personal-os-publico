import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, forgetScreens, isPhone, openCapture, seed, signIn } from './support'

/** Regras WCAG 2.1 A/AA; falha com qualquer violação séria ou crítica. */
async function audit(page: Page, label: string) {
  await page.waitForTimeout(400)
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const serious = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id}: ${v.help} → ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    )
  expect(serious, `${label}: violações`).toEqual([])
}

type Screens = Array<[path: string, ready: () => Promise<void>]>

async function auditAll(page: Page, screens: Screens) {
  for (const [path, ready] of screens) {
    await page.goto(path)
    await ready()
    await audit(page, path)
  }
}

test('entrar e privacidade (sem sessão) passam no axe', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await audit(page, '/entrar')

  await page.getByRole('link', { name: 'Política de privacidade' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Política de privacidade' })).toBeVisible()
  await audit(page, '/privacidade')
})

/** Entra com uma conta nova e põe um pouco de tudo, para cada tela ser conferida com dados. */
async function fill(page: Page) {
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  const projectId = crypto.randomUUID()
  await seed(rest, 'projects', { id: projectId, workspace_id: workspace, name: 'Site novo' })
  // PostgREST exige as mesmas chaves em todos os objetos de um insert em lote.
  await seed(rest, 'tasks', [
    { id: crypto.randomUUID(), workspace_id: workspace, project_id: null, title: 'Revisar proposta' },
    { id: crypto.randomUUID(), workspace_id: workspace, project_id: projectId, title: 'Escrever a home' },
  ])
  await seed(rest, 'tasks', {
    id: crypto.randomUUID(),
    workspace_id: workspace,
    title: 'Pagar o condomínio',
    due_at: `${new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10)}T00:00:00Z`,
  })
  await seed(rest, 'events', {
    id: crypto.randomUUID(),
    workspace_id: workspace,
    title: 'Dentista',
    starts_at: new Date(Date.now() - 1_800_000).toISOString(),
    ends_at: new Date(Date.now() + 1_800_000).toISOString(),
  })
  await seed(rest, 'notes', {
    id: crypto.randomUUID(),
    workspace_id: workspace,
    title: 'Ata do kickoff',
    content: 'Pauta',
  })

  const exercise = { id: 'e1', name: 'Agachamento', muscle: 'Pernas', sets: 3, reps: 10, kg: 40, rest: 90 }
  const workoutId = crypto.randomUUID()
  await seed(rest, 'workouts', {
    id: workoutId,
    workspace_id: workspace,
    name: 'Treino A',
    exercises: [exercise, { ...exercise, id: 'e2', name: 'Prancha', kg: 0 }],
  })
  const set = { exercise: 'e1', name: 'Agachamento', reps: 10, kg: 40, at: new Date().toISOString() }
  const workoutSession = {
    workspace_id: workspace,
    workout_id: workoutId,
    name: 'Treino A',
    plan: [exercise],
    entries: [{ ...set, n: 1 }],
  }
  await seed(rest, 'workout_sessions', [
    {
      ...workoutSession,
      started_at: new Date(Date.now() - 90_000_000).toISOString(),
      finished_at: new Date(Date.now() - 87_000_000).toISOString(),
    },
    { ...workoutSession, started_at: new Date(Date.now() - 600_000).toISOString(), finished_at: null },
  ])

  const habitId = crypto.randomUUID()
  await seed(rest, 'habits', [
    { id: habitId, workspace_id: workspace, name: 'Ler', frequency: 'daily', starts_on: '2026-01-01' },
    {
      id: crypto.randomUUID(),
      workspace_id: workspace,
      name: 'Inglês',
      frequency: 'week:3',
      starts_on: '2026-01-01',
    },
  ])
  await seed(rest, 'habit_logs', { habit_id: habitId, day: new Date().toISOString().slice(0, 10) })
  await seed(rest, 'goals', {
    workspace_id: workspace,
    name: 'Treinar 150 vezes',
    target: 150,
    source: 'workouts',
    starts_on: '2026-01-01',
  })

  // O mesmo que o botão "Começar" faz.
  await rest('rpc/finance_start', { method: 'POST', body: '{}' })
  const cardId = crypto.randomUUID()
  await seed(rest, 'finance_accounts', {
    id: cardId,
    kind: 'card',
    name: 'Roxo',
    closing_day: 16,
    due_day: 26,
    limit_cents: 500_000,
  })
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const month = `${today.slice(0, 7)}-01`
  await seed(rest, 'finance_bills', { name: 'Internet', kind: 'out', amount_cents: 11_990, starts_on: month })
  const money = { day: today, month, account_id: null }
  await seed(rest, 'finance_entries', [
    { ...money, kind: 'in', description: 'Salário', amount_cents: 500_000 },
    { ...money, kind: 'out', description: 'Loja do centro', amount_cents: 10_420 },
    { ...money, kind: 'out', description: 'Livraria', amount_cents: 8000, account_id: cardId },
  ])

  await forgetScreens(page)
  return { workoutId, habitId, cardId }
}

// Em testes separados, e não num só: cada um tem o próprio limite de tempo, e as telas todas não
// cabem em um quando a máquina do CI está lenta. Tela nova com cartões ou painéis ganha o seu.
test('início e tarefas, com dados, passam no axe', async ({ page }) => {
  await fill(page)
  await auditAll(page, [
    ['/', () => expect(page.getByRole('region', { name: 'Tarefas' })).toBeVisible()],
    ['/tarefas', () => expect(page.getByText('Revisar proposta').first()).toBeVisible()],
    ['/espacos', () => expect(page.getByRole('heading', { level: 1 })).toBeVisible()],
    ['/preferencias', () => expect(page.getByRole('heading', { level: 1 })).toBeVisible()],
  ])

  await page.goto('/tarefas')
  await page.getByRole('button', { name: /^Quando.* Revisar proposta/ }).click()
  await expect(page.getByRole('dialog', { name: 'Quando?' })).toBeVisible()
  await audit(page, 'mudar o dia')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Revisar proposta/ }).click()
  await expect(page.getByLabel('Título')).toBeVisible()
  await audit(page, 'detalhes da tarefa')

  // Sheets e diálogos abertos também
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Tarefas' })).toBeVisible()
  const capture = await openCapture(page)
  await expect(capture.getByRole('textbox')).toBeFocused()
  await audit(page, 'captura rápida')
  await page.keyboard.press('Escape')
  await expect(capture).toBeHidden()

  if (!isPhone(page)) {
    // No celular a busca não fica no topo (desenho "Início — celular").
    await page.getByRole('button', { name: /Buscar ou executar/ }).click()
    await expect(page.getByRole('dialog').first()).toBeVisible()
    await audit(page, '⌘K')
  }
})

test('anotações, com dados e com os cartões abertos, passam no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const [noteId, taskId] = [crypto.randomUUID(), crypto.randomUUID()]
  await seed(rest, 'tasks', { id: taskId, workspace_id, title: 'Mandar as fotos' })
  await seed(rest, 'note_folders', { id: crypto.randomUUID(), workspace_id, name: 'Reuniões' })
  const content = [
    '## Decisões',
    '- Cores frias',
    '',
    `- [ ] [Mandar as fotos](tarefa:${taskId})`,
    '- [x] Fechar as cores',
    '- [ ] Pedir a senha',
  ].join('\n')
  await seed(rest, 'notes', { id: noteId, workspace_id, title: 'Ata do kickoff', content, tags: ['reunião'] })

  await forgetScreens(page)
  await auditAll(page, [
    ['/anotacoes', () => expect(page.getByRole('region', { name: 'Em aberto só nas notas' })).toBeVisible()],
    [
      `/anotacoes/${noteId}`,
      () => expect(page.getByRole('checkbox', { name: /Mandar as fotos/ })).toBeVisible(),
    ],
  ])
  await page.getByRole('button', { name: 'Mais opções da nota' }).click()
  await audit(page, 'menu da nota')
  await page.getByRole('button', { name: 'Mudar de pasta' }).click()
  await expect(page.getByRole('dialog', { name: 'Onde ela fica' })).toBeVisible()
  await audit(page, 'onde ela fica')
  await page.keyboard.press('Escape')
  await page.goto('/anotacoes')
  await page.getByRole('button', { name: 'Nova pasta' }).click()
  await expect(page.getByLabel('Nome da pasta')).toBeVisible()
  await audit(page, 'pasta nova')
})

test('projetos, com dados e com os cartões abertos, passam no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace = await firstWorkspace(rest)
  const [projectId, milestoneId, taskId] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  await seed(rest, 'projects', { id: projectId, workspace_id: workspace, name: 'Site novo', wip_limit: 1 })
  await seed(rest, 'milestones', [
    { id: milestoneId, project_id: projectId, name: 'Site no ar', due_on: inDays(9) },
    { id: crypto.randomUUID(), project_id: projectId, name: 'Textos prontos', due_on: inDays(-3) },
  ])
  const task = { workspace_id: workspace, project_id: projectId, milestone_id: milestoneId, parent_id: null }
  await seed(rest, 'tasks', [
    { ...task, id: taskId, title: 'Escrever a home', status: 'doing', due_at: `${inDays(-2)}T00:00:00Z` },
    { ...task, id: crypto.randomUUID(), title: 'Ajustar o menu', status: 'doing', due_at: null },
    { ...task, id: crypto.randomUUID(), title: 'Subir as fotos', status: 'todo', due_at: null },
  ])
  await seed(rest, 'tasks', { workspace_id: workspace, parent_id: taskId, title: 'Fazer o topo' })
  const decision = { project_id: projectId, milestone_id: milestoneId, options: ['Eu', 'Uma tradutora'] }
  await seed(rest, 'project_decisions', [
    { ...decision, question: 'Quem escreve em inglês?', choice: null, reason: '', decided_at: null },
    {
      ...decision,
      question: 'Quem traduz?',
      choice: 'Eu',
      reason: 'São só três páginas.',
      decided_at: new Date().toISOString(),
    },
  ])

  await forgetScreens(page)
  await auditAll(page, [
    ['/projetos', () => expect(page.getByText('dias de atraso')).toBeVisible()],
    ['/projetos?novo=1', () => expect(page.getByRole('dialog', { name: 'Novo projeto' })).toBeVisible()],
    [`/projetos/${projectId}`, () => expect(page.getByText(/Passou do limite de 1/)).toBeVisible()],
    [
      `/projetos/${projectId}?marco=${milestoneId}`,
      () => expect(page.getByRole('button', { name: 'Concluir marco' })).toBeVisible(),
    ],
    [
      `/projetos/${projectId}?ver=roadmap`,
      () => expect(page.getByRole('heading', { name: 'Seu ritmo' })).toBeVisible(),
    ],
    [
      `/projetos/${projectId}?ver=documentos`,
      () => expect(page.getByRole('region', { name: 'Arquivos' })).toBeVisible(),
    ],
    [
      `/projetos/${projectId}?ver=decisoes`,
      () => expect(page.getByText('São só três páginas.')).toBeVisible(),
    ],
    ['/revisao', () => expect(page.getByRole('region', { name: 'Decisões em aberto' })).toBeVisible()],
  ])
  await page.goto(`/projetos/${projectId}?marco=${milestoneId}`)
  await page.getByRole('button', { name: 'Editar marco' }).click()
  await expect(page.getByRole('textbox', { name: 'Nome do marco' })).toBeVisible()
  await audit(page, 'cartão do marco')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Editar projeto' })).toBeVisible()
  await audit(page, 'editar projeto')
})

test('ideias, com dados e com uma aberta, passam no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const idea = {
    ...{ workspace_id, stage: 'captured', looked_at: ago(0), became_at: null as string | null },
    ...{ for_whom: '', to_find_out: '', first_step: '' },
  }
  await seed(rest, 'ideas', [
    { ...idea, title: 'Horta na varanda', stage: 'evaluating', looked_at: ago(30) },
    { ...idea, title: 'Clube de leitura', for_whom: 'A turma', to_find_out: 'Onde', first_step: 'Convidar' },
    { ...idea, title: 'Trocar a bicicleta' },
    { ...idea, title: 'Aula de cerâmica', became_at: ago(3) },
  ])
  await forgetScreens(page)
  await auditAll(page, [
    ['/ideias', () => expect(page.getByRole('region', { name: 'Saíram do papel' })).toBeVisible()],
  ])
  const hand = page.getByRole('article', { name: 'Ideia na mão' })
  await page.getByRole('button', { name: /^Trocar a bicicleta/ }).click()
  await expect(hand.getByRole('textbox', { name: 'Para quem é?' })).toBeVisible()
  await audit(page, 'uma ideia sem respostas')
  await page.goto('/ideias')
  await page.getByRole('button', { name: /^Clube de leitura/ }).click()
  await expect(hand).toContainText('Planejada')
  await audit(page, 'uma ideia planejada')
  await hand.getByRole('button', { name: 'Editar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Editar a ideia' })).toBeVisible()
  await audit(page, 'editar a ideia')
})

test('biblioteca, com dados e com os cartões abertos, passa no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const link = {
    ...{ workspace_id, kind: 'read', created_at: ago(1) },
    ...{ read_at: null as string | null, takeaway: '' },
  }
  await seed(rest, 'saved_links', [
    ...Array.from({ length: 11 }, (_, i) => ({
      ...link,
      title: `Um texto para ler, número ${i + 1}`,
      url: `https://example.com/${i}`,
      created_at: ago(i * 7),
    })),
    {
      ...link,
      title: 'Um texto lido',
      url: 'https://example.com/lido',
      read_at: ago(0),
      takeaway: 'Uma linha.',
    },
    { ...link, title: 'Um vídeo', url: 'https://youtu.be/abc', created_at: ago(2) },
    { ...link, title: 'Um disco', url: 'https://open.spotify.com/album/abc', created_at: ago(3) },
    { ...link, title: 'Portal do aluno', url: 'https://example.com/portal', kind: 'shortcut' },
  ])
  await forgetScreens(page)
  await auditAll(page, [
    ['/', () => expect(page.getByRole('region', { name: 'Atalhos' })).toBeVisible()],
    ['/biblioteca', () => expect(page.getByRole('region', { name: 'Estante' })).toBeVisible()],
  ])
  await page.getByRole('button', { name: /^Ver mais/ }).click()
  await page.getByRole('button', { name: 'Editar os atalhos' }).click()
  await audit(page, 'banca inteira e atalhos em edição')
  await page.getByRole('button', { name: 'Editar Portal do aluno' }).click()
  await expect(page.getByRole('dialog', { name: 'Editar o atalho' })).toBeVisible()
  await audit(page, 'um atalho')
  await page.goto('/biblioteca')
  await page.getByRole('button', { name: /^Um vídeo/ }).click()
  const hand = page.getByRole('article', { name: 'Link na mão' })
  await expect(hand.getByRole('heading', { name: 'Um vídeo' })).toBeVisible()
  await audit(page, 'um link na mão')
  await hand.getByRole('button', { name: 'Já vi' }).click()
  await expect(hand.getByRole('textbox', { name: 'O que ficou?' })).toBeVisible()
  await audit(page, 'o que ficou')
})

test('revisão, com dados e com os cartões abertos, passa no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
  const day = (days: number) => `${inDays(days).slice(0, 10)}T00:00:00Z`
  const task = { workspace_id, status: 'todo', due_at: null, completed_at: null }
  await seed(rest, 'tasks', [
    { ...task, title: 'Pagar o condomínio', due_at: day(-3) },
    { ...task, title: 'Ligar para a gráfica', due_at: day(-2) },
    { ...task, title: 'Trocar a lâmpada' },
    ...[0, 1, 2, 8, 9, 15].map((ago) => ({
      ...task,
      title: 'Feita',
      status: 'done',
      completed_at: inDays(-ago),
    })),
  ])
  await seed(rest, 'notes', { workspace_id, title: 'Ata do kickoff', content: 'Pauta' })

  await forgetScreens(page)
  const decide = page.getByRole('region', { name: 'Para decidir' })
  await auditAll(page, [
    [
      '/revisao?semana=esta',
      () => expect(page.getByRole('region', { name: 'A semana em números' }).getByRole('list')).toBeVisible(),
    ],
  ])
  await page
    .getByRole('region', { name: 'A semana que passou' })
    .getByRole('button', { name: /tarefas? feitas?/ })
    .first()
    .click()
  await expect(page.getByRole('dialog').getByText('Feita').first()).toBeVisible()
  await audit(page, 'um dia que passou')
  await page.keyboard.press('Escape')
  await decide.getByRole('button', { name: 'Ver todas' }).click()
  const all = page.getByRole('dialog', { name: '2 atrasadas' })
  await audit(page, 'todas as atrasadas')
  await all.getByRole('button', { name: /^Passar as 2/ }).click()
  await expect(decide.getByRole('heading', { name: 'Semana decidida' })).toBeVisible()
  await audit(page, 'semana decidida')
  await decide.getByRole('button', { name: 'Encaixar a sem data' }).click()
  await expect(decide.getByRole('heading', { name: 'Trocar a lâmpada' })).toBeVisible()
  await audit(page, 'encaixar as sem data')
})

test('calendário, com dados, com o mês e os cartões abertos, passa no axe', async ({ page }) => {
  await fill(page)
  await auditAll(page, [
    ['/agenda', () => expect(page.getByRole('button', { name: /Dentista/ }).first()).toBeVisible()],
    ['/agenda?visao=mes', () => expect(page.getByRole('region', { name: 'Mês' })).toBeVisible()],
  ])

  await page.goto('/agenda')
  await page
    .getByRole('button', { name: /^Evento: Dentista/ })
    .first()
    .click()
  await expect(page.getByLabel('Nome do evento')).toBeVisible()
  await audit(page, 'cartão do evento')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Novo evento' }).click()
  await expect(page.getByPlaceholder('O que vai ser?')).toBeVisible()
  await audit(page, 'evento novo')
})

test('treinos e hábitos, com dados, passam no axe', async ({ page }) => {
  const { workoutId, habitId } = await fill(page)
  await auditAll(page, [
    ['/treinos', () => expect(page.getByText('Treinos feitos')).toBeVisible()],
    ['/treinos?ficha=nova', () => expect(page.getByLabel('Exercícios, um por linha')).toBeVisible()],
    [`/treinos?ficha=${workoutId}`, () => expect(page.getByLabel('Nome')).toBeVisible()],
    ['/treinos/andamento', () => expect(page.getByRole('heading', { name: 'Agachamento' })).toBeVisible()],
    ['/habitos', () => expect(page.getByText('Treinar 150 vezes')).toBeVisible()],
    [`/habitos?habito=${habitId}`, () => expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()],
    [`/habitos?editar=${habitId}`, () => expect(page.getByLabel('Nome')).toBeVisible()],
    ['/habitos?meta=nova', () => expect(page.getByLabel('Quantas vezes')).toBeVisible()],
  ])
  await page.goto('/habitos?editar=novo')
  await page.getByLabel('Novo hábito').fill('Meditar 3 vezes por semana às 7h')
  await expect(page.getByRole('button', { name: 'Criar', exact: true })).toBeVisible()
  await audit(page, 'hábito novo')
})

test('finanças, com dados, passa no axe', async ({ page }) => {
  const { cardId } = await fill(page)
  await auditAll(page, [
    ['/financas', () => expect(page.getByRole('heading', { name: 'Para onde foi' })).toBeVisible()],
    ['/financas?lancar=1', () => expect(page.getByLabel('O que foi')).toBeVisible()],
    ['/financas?gastos=sem', () => expect(page.getByLabel('Categoria de Loja do centro')).toBeVisible()],
    [`/financas?cartao=${cardId}`, () => expect(page.getByLabel('A fatura fecha')).toBeVisible()],
    ['/financas?conta=novo', () => expect(page.getByLabel('Primeiro vencimento')).toBeVisible()],
    ['/financas?importar=1', () => expect(page.getByText(/OFX ou CSV/).first()).toBeVisible()],
  ])
  // O que só aparece mexendo: a leitura da frase, a conta aberta e os valores escondidos.
  await page.goto('/financas')
  await page.getByLabel('O que você gastou?').fill('jantar 9000')
  await expect(page.getByText(/! Passa R\$/)).toBeVisible()
  await audit(page, 'finanças, passando do dia')
  await page
    .getByRole('list', { name: 'Para pagar' })
    .getByRole('button', { name: /^Internet/ })
    .click()
  await expect(page.getByRole('button', { name: 'Deslize quando pagar' })).toBeVisible()
  await audit(page, 'conta a pagar')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Esconder valores' }).click()
  await audit(page, 'finanças, valores escondidos')
})

test('finanças, primeira vez, passa no axe', async ({ page }) => {
  await signIn(page)
  await page.goto('/financas')
  await page.getByLabel('O que entra').fill('7800')
  await page.getByLabel(/^O que sai todo mês/).fill('aluguel 2100 dia 5')
  await expect(page.getByText(/livres/)).toBeVisible()
  await audit(page, 'finanças, primeira vez')
})

test('Alimentação, com dados e com os painéis abertos, passa no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  let meals: { id: string }[] = []
  await expect
    .poll(async () => (meals = await rest<{ id: string }[]>('food_meals?select=id&order=position')).length)
    .toBe(4)
  const dishId = crypto.randomUUID()
  await seed(rest, 'food_dishes', {
    id: dishId,
    name: 'Arroz com xablau',
    prep_minutes: 20,
    items: [
      { name: 'Arroz', food: 'taco:3', qty: 100, unit: 'g', grams: 100 },
      { name: 'Xablau', food: null, qty: 1, unit: null, grams: null },
    ],
  })
  await seed(
    rest,
    'food_entries',
    meals.slice(1).map(({ id }) => ({ day: today, meal_id: id, name: 'Arroz com xablau', dish_id: dishId })),
  )
  const dinner = `${today}_${meals[3]?.id}`
  // A semana que vem está sempre vazia. Na de hoje, no último dia, já não sobra refeição para preencher.
  const nextWeek = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10)

  await forgetScreens(page)
  await auditAll(page, [
    ['/alimentacao', () => expect(page.getByRole('region', { name: 'Hoje', exact: true })).toBeVisible()],
    [
      `/alimentacao?trocar=${dinner}`,
      () => expect(page.getByLabel(/^Procurar um prato ou escrever/)).toBeVisible(),
    ],
    [`/alimentacao?comi=${dinner}`, () => expect(page.getByLabel('O que e quanto')).toBeVisible()],
    [
      `/alimentacao?prato=${dishId}`,
      () => expect(page.getByRole('dialog', { name: 'Arroz com xablau' })).toBeVisible(),
    ],
    [`/alimentacao?editar=${dishId}`, () => expect(page.getByText('Qual alimento é?')).toBeVisible()],
    ['/alimentacao?prato=todos', () => expect(page.getByLabel(/^Procurar por nome/)).toBeVisible()],
    ['/alimentacao?compras=1', () => expect(page.getByRole('dialog', { name: 'No mercado' })).toBeVisible()],
    [
      `/alimentacao?semana=${nextWeek}&preencher=1`,
      () => expect(page.getByRole('button', { name: /^Pôr (as \d+ )?no plano/ })).toBeVisible(),
    ],
    ['/alimentacao?refeicoes=1', () => expect(page.getByLabel('Calorias (kcal)')).toBeVisible()],
  ])
})

test('Estudos, com dados, com os painéis e o cronômetro, passa no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const space = await firstWorkspace(rest)
  const courseId = crypto.randomUUID()
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
  const lesson = (module: string, title: string, done_at: string | null = null) => ({
    id: crypto.randomUUID(),
    module,
    title,
    done_at,
  })
  const lessons = [
    lesson('Repetição', 'O laço while', ago(26)),
    lesson('Repetição', 'O laço for'),
    lesson('Listas', 'Fatiar'),
  ]
  await seed(rest, 'study_courses', {
    id: courseId,
    workspace_id: space,
    name: 'Lógica',
    kind: 'online',
    art: 'blocos',
    lessons,
  })
  await seed(rest, 'study_sessions', {
    course_id: courseId,
    lesson_id: lessons[0]?.id,
    started_at: ago(27),
    finished_at: ago(26),
    completed: true,
  })
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  await seed(rest, 'tasks', {
    workspace_id: space,
    title: 'Prova 1',
    due_at: `${inDays(9)}T00:00:00Z`,
    course_id: courseId,
  })

  await forgetScreens(page)
  await auditAll(page, [
    ['/estudos', () => expect(page.getByRole('heading', { name: 'Vale olhar' })).toBeVisible()],
    [`/estudos?curso=${courseId}`, () => expect(page.getByRole('dialog', { name: 'Lógica' })).toBeVisible()],
    [`/estudos?editar=${courseId}`, () => expect(page.getByLabel('Aulas, uma por linha')).toBeVisible()],
    ['/estudos?trocar=1', () => expect(page.getByRole('dialog', { name: 'Trocar aula' })).toBeVisible()],
    ['/estudos?meta=1', () => expect(page.getByText('5h por semana')).toBeVisible()],
    [`/estudos?prova=${courseId}`, () => expect(page.getByLabel('O que é')).toBeVisible()],
  ])
  await seed(rest, 'study_sessions', { course_id: courseId, lesson_id: lessons[1]?.id, started_at: ago(0.2) })
  await forgetScreens(page)
  await auditAll(page, [['/estudos/andamento', () => expect(page.getByText('contando')).toBeVisible()]])
})

test('lixeira, cópia de segurança e restaurar passam no axe', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  await seed(rest, 'tasks', [
    { workspace_id, title: 'Ligar para a gráfica' },
    { workspace_id, title: 'Rascunho velho' },
  ])
  await seed(rest, 'finance_accounts', { kind: 'bank', name: 'Conta de casa' })
  await rest('tasks?id=not.is.null', {
    method: 'PATCH',
    body: JSON.stringify({ deleted_at: new Date().toISOString() }),
  })
  await forgetScreens(page)
  await auditAll(page, [
    ['/preferencias', () => expect(page.getByText('Você ainda não tem uma cópia')).toBeVisible()],
    ['/preferencias/restaurar', () => expect(page.getByText('Solte aqui o arquivo')).toBeVisible()],
    ['/lixeira', () => expect(page.getByRole('button', { name: 'Esvaziar' })).toBeVisible()],
  ])
  await page
    .getByRole('button', { name: /^Rascunho velho, tarefa/ })
    .first()
    .click()
  await audit(page, 'item da lixeira aberto')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Esvaziar' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await audit(page, 'esvaziar a lixeira')
})
