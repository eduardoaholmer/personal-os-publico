import { type FakeDb } from '@/test/fake-supabase'
import { addDays, localDateKey, weekdayOf, zonedToUtc } from '@/lib/dates'

/**
 * Os dados da demonstração: uma pessoa inventada, com o dia contado a partir de hoje para as
 * telas nunca parecerem velhas. Nada aqui veio de uma conta de verdade.
 */
type Row = Record<string, unknown>

export const DEMO_USER = '00000000-0000-4000-8000-000000000001'

export function seed(db: FakeDb, now: Date, timeZone: string) {
  const today = localDateKey(now, timeZone)
  const day = (offset: number) => addDays(today, offset)
  const at = (offset: number, time: string) => zonedToUtc(day(offset), time, timeZone).toISOString()
  /** Dia sem hora: meia-noite UTC, como o app grava. */
  const due = (offset: number) => ({ due_at: `${day(offset)}T00:00:00.000Z`, has_time: false })
  const past = (offset: number, time: string) => {
    const moment = at(offset, time)
    return moment < now.toISOString() ? moment : new Date(now.getTime() - 60_000).toISOString()
  }

  let last = 1
  const id = () => `00000000-0000-4000-8000-${String(++last).padStart(12, '0')}`
  const stamp = at(-40, '09:00')
  const add = (table: string, row: Row): string => {
    const made = {
      user_id: DEMO_USER,
      deleted_at: null,
      created_at: stamp,
      updated_at: stamp,
      id: id(),
      ...row,
    }
    ;(db.tables[table] ??= []).push(made)
    return made.id
  }

  add('profiles', {
    id: DEMO_USER,
    display_name: 'Ana',
    timezone: timeZone,
    week_start: 1,
    preferences: {
      workspaces_seeded_at: stamp,
      onboarding_dismissed_at: stamp,
      study_goal: 240,
      food_goal: { kcal: 2000, protein: 100, carbs: 240, fat: 65 },
    },
  })

  const space = (name: string, color: string, icon: string, position: number) =>
    add('workspaces', { name, color, icon, position, archived_at: null })
  const home = space('Pessoal', 'cyan', 'star', 1)
  const work = space('Trabalho', 'blue', 'briefcase', 2)
  const college = space('Faculdade', 'violet', 'book', 3)

  // Projetos, marcos, decisões e tarefas
  const project = (workspace_id: string, name: string, description: string, position: number) =>
    add('projects', {
      workspace_id,
      name,
      description,
      position,
      status: 'active',
      stack: [],
      links: [],
      wip_limit: position === 1 ? 3 : null,
      archived_at: null,
    })
  const bakery = project(work, 'Site da padaria', 'Site com cardápio, horários e encomendas.', 1)
  const thesis = project(college, 'Trabalho final', 'Três capítulos sobre hábitos de leitura.', 2)
  const moving = project(home, 'Mudança de casa', 'Do contrato até a última caixa.', 3)

  const milestone = (project_id: string, name: string, due: number, position: number, done?: number) =>
    add('milestones', {
      project_id,
      name,
      due_on: day(due),
      position,
      completed_at: done === undefined ? null : at(done, '15:00'),
    })
  milestone(bakery, 'Protótipo aprovado', -11, 1, -12)
  const menu = milestone(bakery, 'Cardápio online', 3, 2)
  const live = milestone(bakery, 'Site no ar', 14, 3)
  milestone(thesis, 'Capítulo 1', -7, 1, -8)
  const chapter = milestone(thesis, 'Capítulo 2', 6, 2)
  milestone(moving, 'Contrato assinado', -5, 1, -5)
  const boxes = milestone(moving, 'Caixas prontas', 5, 2)

  add('project_decisions', {
    project_id: bakery,
    milestone_id: live,
    question: 'Encomenda pelo site ou só pelo WhatsApp?',
    options: ['Pelo site', 'Só pelo WhatsApp'],
    choice: null,
    reason: '',
    due_on: day(4),
    decided_at: null,
  })
  add('project_decisions', {
    project_id: bakery,
    milestone_id: menu,
    question: 'Quem escreve os textos?',
    options: ['A padaria', 'Eu'],
    choice: 'Eu',
    reason: 'A padaria revisa, e o prazo fica na minha mão.',
    due_on: null,
    decided_at: at(-9, '11:00'),
  })

  let position = 0
  const task = (workspace_id: string, title: string, patch: Row = {}) =>
    add('tasks', {
      workspace_id,
      title,
      project_id: null,
      milestone_id: null,
      parent_id: null,
      course_id: null,
      notes: '',
      status: 'todo',
      priority: 'medium',
      due_at: null,
      has_time: false,
      remind_at: null,
      remind_before: null,
      remind_before_2: null,
      recurrence: null,
      calendar: null,
      pull_number: null,
      pull_answered: false,
      position: ++position,
      completed_at: null,
      created_at: at(-14, '09:00'),
      updated_at: at(-3, '09:00'),
      ...patch,
    })
  const inBakery = { project_id: bakery, milestone_id: menu }
  const inThesis = { project_id: thesis, milestone_id: chapter }
  const inMoving = { project_id: moving, milestone_id: boxes }
  const send = task(work, 'Enviar o cardápio para revisão', {
    ...inBakery,
    ...due(0),
    priority: 'high',
    status: 'doing',
  })
  for (const [title, done] of [
    ['Conferir os preços', true],
    ['Trocar a foto do pão de queijo', false],
  ] as const)
    task(work, title, {
      parent_id: send,
      status: done ? 'done' : 'todo',
      completed_at: done ? past(-1, '16:00') : null,
    })
  task(college, 'Revisar as referências do capítulo 2', { ...inThesis, ...due(0) })
  task(home, 'Ligar para a transportadora', { ...inMoving, ...due(0) })
  task(home, 'Comprar o presente da Júlia', { ...due(0), priority: 'low' })
  task(home, 'Pagar o condomínio', { ...due(-1), priority: 'high' })
  task(work, 'Fotografar os pães novos', { ...inBakery, ...due(2) })
  task(work, 'Ajustar o topo no celular', { ...inBakery, status: 'review' })
  task(work, 'Escolher o endereço do site', { project_id: bakery, milestone_id: live, ...due(8) })
  task(college, 'Escrever a conclusão do capítulo 2', { ...inThesis, ...due(4) })
  task(home, 'Separar os livros para doar', inMoving)
  task(home, 'Marcar a revisão da bicicleta')
  const finished: [workspace: string, link: Row, titles: string[]][] = [
    [
      work,
      {},
      [
        'Responder os e-mails',
        'Enviar a nota fiscal',
        'Organizar as pastas',
        'Marcar a reunião',
        'Revisar o contrato',
      ],
    ],
    [
      work,
      inBakery,
      [
        'Fechar as cores do site',
        'Listar os produtos',
        'Escolher as fontes',
        'Desenhar o topo',
        'Reunir as fotos',
      ],
    ],
    [
      college,
      inThesis,
      ['Ler dois artigos', 'Montar o sumário', 'Transcrever a entrevista', 'Separar as citações'],
    ],
    [
      home,
      inMoving,
      ['Embalar a cozinha', 'Comprar as caixas', 'Pedir três orçamentos', 'Medir a sala nova'],
    ],
  ]
  ;[0, 0, -1, -1, -2, -2, -3, -4, -5, -6, -7, -8, -8, -9, -10, -11, -12, -13].forEach((offset, i) => {
    const [workspace, link, titles] = finished[i % 4] as (typeof finished)[number]
    task(workspace, titles[Math.floor(i / 4)] as string, {
      ...link,
      status: 'done',
      completed_at: past(offset, i % 2 ? '08:40' : '08:10'),
    })
  })
  task(home, 'Ideia repetida', { deleted_at: at(-2, '10:00') })

  // Estudos
  const lesson = (module: string, title: string, done?: number) => ({
    id: id(),
    module,
    title,
    done_at: done === undefined ? null : at(done, '20:00'),
  })
  const lessons = [
    lesson('Base', 'Variáveis', -9),
    lesson('Base', 'Condições', -7),
    lesson('Base', 'Laços', -4),
    lesson('Funções', 'O que é uma função', -2),
    lesson('Funções', 'Parâmetros e retorno'),
    lesson('Funções', 'Escopo'),
    lesson('Listas', 'Percorrer uma lista'),
    lesson('Listas', 'Map e filter'),
  ]
  const course = add('study_courses', {
    workspace_id: college,
    name: 'JavaScript do zero',
    kind: 'online',
    art: 'blocos',
    position: 1,
    archived_at: null,
    lessons,
  })
  ;[-9, -7, -4, -2].forEach((offset, i) =>
    add('study_sessions', {
      course_id: course,
      lesson_id: lessons[i]?.id,
      started_at: at(offset, '19:05'),
      finished_at: at(offset, i % 2 ? '19:45' : '20:00'),
      paused_at: null,
      paused_ms: 0,
      completed: true,
    }),
  )

  // Agenda
  const event = (
    workspace_id: string,
    title: string,
    offset: number,
    from: string,
    to: string,
    patch: Row = {},
  ) =>
    add('events', {
      workspace_id,
      title,
      all_day: false,
      starts_at: at(offset, from),
      ends_at: at(offset, to),
      starts_on: null,
      ends_on: null,
      location: '',
      notes: '',
      course_id: null,
      recurrence: null,
      recurrence_until: null,
      recurrence_skip: [],
      remind_before: null,
      remind_before_2: null,
      ...patch,
    })
  event(work, 'Reunião com a padaria', 0, '09:30', '10:30', { location: 'Videochamada' })
  event(work, 'Montar a página do cardápio', 0, '11:00', '12:00')
  event(home, 'Dentista', 0, '14:00', '15:00', { location: 'Rua das Flores, 120' })
  event(college, 'Orientação do trabalho final', 0, '16:30', '17:30')
  event(college, 'Estudar JavaScript', 0, '19:00', '20:00', { course_id: course })
  event(home, 'Almoço em família', 1, '12:30', '14:30')
  event(college, 'Estudar JavaScript', 2, '19:00', '20:00', { course_id: course })
  event(work, 'Entrega do cardápio', 3, '10:00', '10:30')
  event(home, 'Cinema com a Júlia', 4, '20:00', '22:00')
  event(home, 'Visita à casa nova', -1, '17:00', '18:00')

  // Notas
  const folder = add('note_folders', { workspace_id: work, name: 'Reuniões', position: 1 })
  const note = (
    workspace_id: string,
    title: string,
    content: string,
    offset: number,
    tags: string[],
    patch: Row = {},
  ) =>
    add('notes', {
      workspace_id,
      title,
      content,
      tags,
      favorite: false,
      folder_id: null,
      updated_at: past(offset, '08:00'),
      ...patch,
    })
  const minutes = note(
    work,
    'Reunião com a padaria',
    [
      '## Decisões',
      '- Cores quentes e fotos grandes',
      '- Cardápio logo no começo da página',
      '',
      '## A fazer',
      `- [ ] [Enviar o cardápio para revisão](tarefa:${send})`,
      '- [x] Fechar as cores do site',
      '- [ ] Pedir a senha do domínio',
    ].join('\n'),
    0,
    ['reunião'],
    { folder_id: folder, favorite: true },
  )
  db.tables.entity_links = [
    {
      id: id(),
      user_id: DEMO_USER,
      source_type: 'note',
      source_id: minutes,
      target_type: 'task',
      target_id: send,
      created_at: stamp,
      updated_at: stamp,
    },
  ]
  note(
    college,
    'Ideias para o capítulo 2',
    'Comparar os três estudos de caso antes de concluir.\n\n> O que muda quando a leitura vira hábito?',
    -1,
    ['faculdade'],
  )
  note(home, 'Lista da mudança', '- Medir a sala\n- Trocar o endereço no banco\n- Avisar o condomínio', -2, [
    'casa',
  ])

  // Hábitos e metas
  const habit = (name: string, frequency: string, done: (offset: number) => boolean) => {
    const made = add('habits', {
      workspace_id: home,
      name,
      frequency,
      source: 'manual',
      remind_at: null,
      pauses: [],
      starts_on: day(-40),
    })
    for (let offset = -40; offset <= 0; offset++)
      if (done(offset)) add('habit_logs', { habit_id: made, day: day(offset) })
    return made
  }
  const reading = habit('Ler 20 minutos', 'daily', (d) => d > -17 || d % 4 !== 0)
  habit('Caminhar', 'daily', (d) => d < 0 && d % 5 !== 0)
  habit('Inglês', 'week:3', (d) => d < 0 && [1, 3, 5].includes(weekdayOf(day(d))))
  const goal = (name: string, target: number, source: string, habit_id: string | null = null) =>
    add('goals', {
      workspace_id: home,
      name,
      target,
      source,
      habit_id,
      project_id: null,
      starts_on: day(-40),
      ends_on: day(50),
    })
  goal('Ler 60 dias', 60, 'habit', reading)
  goal('Treinar 30 vezes', 30, 'workouts')

  // Treinos
  const exercise = (name: string, muscle: string, kg: number) => ({
    id: id(),
    name,
    muscle,
    sets: 3,
    reps: 10,
    kg,
    rest: 90,
  })
  const sheets = [
    {
      name: 'Treino A',
      focus: 'Pernas e peito',
      plan: [
        exercise('Agachamento', 'Pernas', 40),
        exercise('Supino', 'Peito', 30),
        exercise('Prancha', 'Core', 0),
      ],
    },
    {
      name: 'Treino B',
      focus: 'Costas e ombros',
      plan: [
        exercise('Remada', 'Costas', 35),
        exercise('Desenvolvimento', 'Ombros', 16),
        exercise('Levantamento terra', 'Costas', 50),
      ],
    },
  ].map((sheet, i) => ({
    ...sheet,
    id: add('workouts', {
      workspace_id: home,
      name: sheet.name,
      focus: sheet.focus,
      exercises: sheet.plan,
      position: i + 1,
    }),
  }))
  ;[-23, -21, -18, -16, -14, -11, -9, -7, -4, -2].forEach((offset, i) => {
    const sheet = sheets[i % 2] as (typeof sheets)[number]
    add('workout_sessions', {
      workspace_id: home,
      workout_id: sheet.id,
      name: sheet.name,
      plan: sheet.plan,
      entries: sheet.plan.flatMap((e, j) =>
        [1, 2, 3].map((n) => ({
          exercise: e.id,
          name: e.name,
          n,
          reps: 10,
          kg: e.kg ? e.kg - 10 + Math.floor(i / 2) * 2.5 : 0,
          at: at(offset, `07:${String(5 + j * 12 + n * 3).padStart(2, '0')}`),
        })),
      ),
      notes: '',
      started_at: at(offset, '07:00'),
      finished_at: at(offset, '07:48'),
    })
  })

  // Alimentação
  const meals = [
    ['Café', '07:30', 'cafe'],
    ['Almoço', '12:30', 'prato'],
    ['Lanche', '16:00', 'fruta'],
    ['Jantar', '20:00', 'lua'],
  ].map(([name, at_time, icon], i) => add('food_meals', { name, at_time, icon, position: i, hidden: false }))
  const item = (name: string, food: number, grams: number) => ({
    name,
    food: `taco:${food}`,
    qty: grams,
    unit: 'g',
    grams,
  })
  const dish = (name: string, items: Row[], prep_minutes: number, freezer = false) => ({
    name,
    items,
    id: add('food_dishes', { name, items, servings: 1, prep_minutes, freezer }),
  })
  const menuOfDay = [
    dish(
      'Iogurte com banana e aveia',
      [item('Iogurte', 448, 150), item('Banana', 182, 75), item('Aveia', 7, 30)],
      5,
    ),
    dish(
      'Arroz, feijão e frango',
      [item('Arroz', 3, 150), item('Feijão', 561, 100), item('Frango', 410, 120), item('Alface', 78, 30)],
      35,
      true,
    ),
    dish('Pão com ovo', [item('Pão francês', 53, 50), item('Ovo', 488, 90)], 10),
    dish(
      'Macarrão com brócolis',
      [item('Macarrão', 40, 90), item('Brócolis', 100, 120), item('Azeite', 260, 10)],
      20,
    ),
  ]
  const nums = [
    [268, 12, 42, 7],
    [462, 46, 56, 5],
    [281, 16, 30, 10],
    [452, 11, 75, 11],
  ]
  for (let offset = -6; offset <= 3; offset++)
    meals.forEach((meal_id, i) => {
      const plate = menuOfDay[offset % 2 && i > 0 ? (i % 3) + 1 : i] as (typeof menuOfDay)[number]
      const [kcal, protein, carbs, fat] = nums[menuOfDay.indexOf(plate)] as number[]
      const hour = ['07:40', '12:50', '16:15', '20:20'][i] as string
      const eaten = at(offset, hour) < now.toISOString()
      add('food_entries', {
        day: day(offset),
        meal_id,
        place: 'home',
        dish_id: plate.id,
        name: plate.name,
        items: null,
        portions: 1,
        eaten_at: eaten ? at(offset, hour) : null,
        ...(eaten ? { kcal, protein, carbs, fat } : { kcal: null, protein: null, carbs: null, fat: null }),
        partial: false,
        thawed_at: null,
      })
    })

  // Finanças
  const money = [
    ['Mercado', 'mercado', 90_000],
    ['Restaurantes', 'restaurantes', 40_000],
    ['Transporte', 'transporte', 25_000],
    ['Casa', 'casa', null],
    ['Lazer', 'lazer', 30_000],
  ].map(([name, icon, limit_cents], i) => add('finance_categories', { name, icon, limit_cents, position: i }))
  const [market, food, transport, house, fun] = money as [string, string, string, string, string]
  const bank = add('finance_accounts', {
    kind: 'bank',
    name: 'Conta',
    closing_day: null,
    due_day: null,
    limit_cents: null,
    remind_days: null,
  })
  const card = add('finance_accounts', {
    kind: 'card',
    name: 'Cartão azul',
    closing_day: 20,
    due_day: 28,
    limit_cents: 400_000,
    remind_days: 2,
  })
  /** O dia `n` do mês que fica `back` meses atrás. */
  const onDay = (n: number, back = 0) => {
    const [year = 0, month = 0] = today.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1 - back, n)).toISOString().slice(0, 10)
  }
  const MONTHS = 5
  const entry = (
    description: string,
    amount_cents: number,
    on: string,
    category_id: string | null,
    patch: Row = {},
  ) => {
    if (on > today) return
    add('finance_entries', {
      kind: 'out',
      description,
      amount_cents,
      day: on,
      month: `${on.slice(0, 7)}-01`,
      account_id: bank,
      category_id,
      bill_id: null,
      pays_card_id: null,
      installment: null,
      installments: null,
      group_id: null,
      import_id: null,
      import_key: null,
      ...patch,
    })
  }
  /** Uma conta de todo mês, já paga em cada vencimento que passou. */
  const bill = (name: string, kind: string, amount_cents: number, due_day: number) => {
    const bill_id = add('finance_bills', {
      name,
      kind,
      amount_cents,
      starts_on: onDay(due_day, MONTHS),
      every_months: 1,
      ends_on: null,
      remind_days: null,
    })
    for (let back = MONTHS; back >= 0; back--)
      entry(name, amount_cents, onDay(due_day, back), kind === 'out' ? house : null, { kind, bill_id })
  }
  bill('Salário', 'in', 480_000, 1)
  bill('Aluguel', 'out', 140_000, 1)
  bill('Luz', 'out', 13_400, 10)
  bill('Internet', 'out', 9_990, 15)

  const card_purchases = [
    ['Pizza de sexta', 7_800, 5, food],
    ['Cinema', 5_600, 9, fun],
    ['Show no parque', 9_000, 18, fun],
  ] as const
  // Nenhum dia passa do que cabe nele: a tela abre bem em qualquer dia do mês.
  const purchases = [
    ['Feira', 6_350, 2, market],
    ['Ônibus', 6_000, 4, transport],
    ['Mercado do bairro', 9_430, 6, market],
    ['Feira', 5_870, 10, market],
    ['Mercado do bairro', 9_820, 13, market],
    ['Almoço com a turma', 5_400, 16, food],
    ['Ônibus', 3_600, 19, transport],
    ['Feira', 7_120, 22, market],
    ['Farmácia', 4_390, 25, house],
  ] as const
  for (let back = MONTHS; back >= 0; back--) {
    const varied = (cents: number) => Math.round((cents * (100 + ((back * 7) % 19))) / 100)
    for (const [name, cents, n, category] of purchases) entry(name, varied(cents), onDay(n, back), category)
    // Compras até o dia 20 entram na fatura que vence no dia 28 do mesmo mês.
    let invoice = 0
    for (const [name, cents, n, category] of card_purchases) {
      invoice += varied(cents)
      entry(name, varied(cents), onDay(n, back), category, { account_id: card })
    }
    entry('Fatura Cartão azul', invoice, onDay(28, back), null, { kind: 'payment', pays_card_id: card })
  }

  // Ideias e biblioteca
  const idea = (title: string, stage: string, looked: number, patch: Row = {}) =>
    add('ideas', {
      workspace_id: home,
      title,
      stage,
      notes: '',
      for_whom: '',
      to_find_out: '',
      first_step: '',
      project_id: null,
      task_id: null,
      looked_at: at(looked, '09:00'),
      became_at: null,
      created_at: at(looked - 3, '09:00'),
      ...patch,
    })
  idea('App de receitas da família', 'planned', -1, {
    for_whom: 'Minha família',
    to_find_out: 'Se alguém já tem as receitas digitadas',
    first_step: 'Fotografar o caderno da avó',
  })
  idea('Clube de leitura do bairro', 'evaluating', -4, { for_whom: 'Os vizinhos' })
  idea('Horta na varanda', 'captured', -12)
  idea('Aula de cerâmica', 'captured', -2)
  const link = (title: string, url: string, saved: number, patch: Row = {}) =>
    add('saved_links', {
      workspace_id: home,
      title,
      url,
      kind: 'read',
      medium: 'read',
      notes: '',
      takeaway: '',
      read_at: null,
      position: 0,
      created_at: at(saved, '21:00'),
      ...patch,
    })
  link('Como escrever textos mais simples', 'https://example.com/textos-simples', -1)
  link('Guia de acessibilidade para iniciantes', 'https://example.com/acessibilidade', -3)
  link('O que faz um bom cardápio', 'https://example.com/cardapio', -6)
  link('Uma conversa sobre hábitos', 'https://example.com/podcast-habitos', -8, { medium: 'listen' })
  link('Por que a gente esquece o que lê', 'https://example.com/memoria', -15, {
    read_at: at(-5, '21:30'),
    takeaway: 'Anotar uma linha depois de ler já ajuda.',
  })
  link('Portal da faculdade', 'https://example.com/portal', -20, {
    kind: 'shortcut',
    medium: null,
    position: 1,
  })
  link('Banco de fotos', 'https://example.com/fotos', -20, { kind: 'shortcut', medium: null, position: 2 })
}
