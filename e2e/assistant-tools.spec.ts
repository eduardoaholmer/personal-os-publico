import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

import { claudeTools, connectClaude } from './claude'
import { api, firstWorkspace, isPhone, seed, signIn } from './support'

/** As ferramentas do conector contra o banco de verdade. */
type Row = Record<string, unknown>

test('o Claude lê, cria e muda pelo conector, com as regras do app', async ({ page }) => {
  test.skip(isPhone(page), 'Não tem tela: uma vez basta')
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const day = (days = 0) =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(Date.now() + days * 86_400_000)
  const [project, note, habit, trained, workout] = [0, 0, 0, 0, 0].map(() => randomUUID()) as [
    string,
    string,
    string,
    string,
    string,
  ]

  await seed(rest, 'projects', { id: project, workspace_id, name: 'Site novo' })
  await seed(rest, 'milestones', [
    { project_id: project, name: 'Desenho', completed_at: new Date().toISOString(), due_on: null },
    { project_id: project, name: 'No ar', completed_at: null, due_on: day(4) },
  ])
  await seed(rest, 'project_decisions', { project_id: project, question: 'Qual fonte?', due_on: day(2) })
  await seed(rest, 'events', {
    workspace_id,
    title: 'Terapia',
    starts_at: `${day(-7)}T21:00:00Z`,
    ends_at: `${day(-7)}T22:00:00Z`,
    recurrence: 'FREQ=WEEKLY',
  })
  await seed(rest, 'notes', {
    id: note,
    workspace_id,
    title: 'Reunião de Março',
    content: 'Orçamento do ateliê',
  })
  await seed(rest, 'entity_links', {
    source_type: 'note',
    source_id: note,
    target_type: 'project',
    target_id: project,
  })
  // Um instante para cada: criados juntos, a ordem entre eles seria sorteada.
  await seed(rest, 'habits', [
    {
      id: habit,
      workspace_id,
      name: 'Ler à noite',
      frequency: 'daily',
      source: 'manual',
      starts_on: day(-20),
      created_at: `${day(-20)}T12:00:00Z`,
    },
    {
      id: trained,
      workspace_id,
      name: 'Treinar',
      frequency: 'week:3',
      source: 'workouts',
      starts_on: day(-20),
      created_at: `${day(-20)}T12:01:00Z`,
    },
  ])
  await seed(rest, 'habit_logs', { habit_id: habit, day: day(-1) })
  await seed(rest, 'goals', {
    ...{ workspace_id, name: 'Ler 20 dias', target: 20, source: 'habit', habit_id: habit },
    ...{ starts_on: day(-10), ends_on: day(20) },
  })
  const exercise = { id: 'x', name: 'Supino', muscle: 'peito', sets: 3, reps: 10, kg: 42.5, rest: 90 }
  await seed(rest, 'workouts', {
    id: workout,
    workspace_id,
    name: 'Treino A',
    focus: '',
    exercises: [exercise],
  })
  await seed(rest, 'workout_sessions', {
    ...{ workspace_id, workout_id: workout, name: 'Treino A', plan: [exercise] },
    entries: [{ exercise: 'x', name: 'Supino', n: 1, reps: 10, kg: 42.5, at: new Date().toISOString() }],
    started_at: new Date().toISOString(),
    finished_at: new Date(Date.now() + 1000).toISOString(),
  })
  await seed(rest, 'finance_categories', { name: 'Só minha' })

  const { access_token } = await connectClaude(page)
  const { use, refused } = claudeTools(access_token)

  await test.step('tarefas', async () => {
    const { criada } = await use<{ criada: Row }>('criar_tarefa', {
      ...{ titulo: 'Pagar luz', dia: day(), hora: '23:59', repete: 'todo dia', prioridade: 'alta' },
      avisar_minutos_antes: 10,
    })
    expect(criada).toMatchObject({ dia: day(), hora: '23:59', prioridade: 'alta', repete: 'Todo dia' })

    const late = await use<{ criada: Row }>('criar_tarefa', { titulo: 'Foto', projeto: 'site', dia: day(-2) })
    expect(late.criada).toMatchObject({ projeto: 'Site novo', atrasada: true })
    const moved = await use<{ tarefa: Row }>('mudar_tarefa', {
      id: late.criada.id,
      dia: day(1),
      hora: '09:00',
    })
    expect(moved.tarefa).toMatchObject({ dia: day(1), hora: '09:00' })

    const done = await use<{ proxima: Row }>('mudar_tarefa', { id: criada.id, situacao: 'feita' })
    expect(done.proxima).toMatchObject({ titulo: 'Pagar luz', hora: '23:59', dia: day(1) })
    expect(await use('mudar_tarefa', { id: criada.id, situacao: 'feita' })).toHaveProperty('sem_mudanca')
    expect(await rest('tasks?select=id&title=eq.Pagar%20luz')).toHaveLength(2)
    expect(await use('listar_tarefas', { situacao: 'feitas', de: day(), ate: day() })).toHaveProperty(
      'total',
      1,
    )
    expect(await use('listar_tarefas', { texto: 'FÓTO' })).toHaveProperty('total', 1)
  })

  await test.step('agenda', async () => {
    const { criado } = await use<{ criado: Row }>('criar_evento', {
      ...{ titulo: 'Jantar', dia: day(), hora: '22:00', ate_hora: '01:00' },
    })
    expect(criado).toMatchObject({ de: '22:00', ate: '01:00', ate_dia: day(1) })
    expect(
      (await use<{ evento: Row }>('mudar_evento', { id: criado.id, hora: '20:00' })).evento,
    ).toMatchObject({
      de: '20:00',
      ate: '23:00',
    })
    const { eventos } = await use<{ eventos: Row[] }>('ver_agenda', { de: day(), ate: day(20) })
    const series = eventos.filter((one) => one.titulo === 'Terapia')
    expect(series.map((one) => one.dia)).toEqual([day(), day(7), day(14)])
    expect(series[0]).toMatchObject({ de: '18:00', ate: '19:00' })
    expect(await refused('mudar_evento', { id: series[0]?.id, titulo: 'Outra' })).toContain('se repete')
  })

  await test.step('o dia inteiro', async () => {
    const today = await use('ver_dia')
    expect(today).toMatchObject({
      dia: day(),
      eventos: [{ titulo: 'Terapia' }, { titulo: 'Jantar' }],
      habitos: [
        { habito: 'Ler à noite', situacao: 'falta fazer' },
        { habito: 'Treinar', situacao: 'feito' },
      ],
      marcos_ate_7_dias: [{ marco: 'No ar', projeto: 'Site novo' }],
      decisoes_ate_7_dias: [{ decidir: 'Qual fonte?' }],
    })
  })

  await test.step('projetos e notas', async () => {
    expect(await use('ver_projeto', { projeto: 'Site novo' })).toMatchObject({
      progresso: { percentual: 50 },
      notas: [{ titulo: 'Reunião de Março' }],
      decisoes: [{ duvida: 'Qual fonte?' }],
    })
    expect((await use<{ notas: Row[] }>('buscar', { texto: 'reuniao atelie' })).notas).toHaveLength(1)
    await use('acrescentar_na_nota', { id: note, texto: '- [ ] Do Claude' })
    expect((await use('ler_nota', { id: note })).texto).toBe('Orçamento do ateliê\n\n- [ ] Do Claude')
    await use('criar_nota', { titulo: 'Bolo', texto: '# Bolo', etiquetas: ['#doce', 'a, b'] })
    expect((await use<{ notas: Row[] }>('listar_notas', { etiqueta: 'a, b' })).notas).toHaveLength(1)
  })

  await test.step('hábitos, treinos, compras, ideias e links', async () => {
    expect(await use('marcar_habito', { habito: 'ler' })).toMatchObject({ situacao: 'feito' })
    expect(await use('marcar_habito', { habito: 'ler' })).toMatchObject({ situacao: 'já estava feito' })
    expect(await refused('marcar_habito', { habito: 'Treinar' })).toContain('sozinho')
    expect(await use('ver_habitos')).toMatchObject({ metas: [{ alvo: 20, feito: 2 }] })
    expect(await use('ver_treinos')).toMatchObject({
      treinos_feitos: [{ exercicios: [{ exercicio: 'Supino', series: ['10 × 42,5 kg'] }] }],
    })
    expect(await use('adicionar_compras', { itens: ['Tomates', 'tomate', 'Leite'] })).toMatchObject({
      adicionados: ['Tomates', 'Leite'],
      ja_estavam: ['Tomates'],
    })
    expect((await use<{ compras_anotadas: Row[] }>('ver_alimentacao')).compras_anotadas).toHaveLength(2)
    await use('ver_estudos')
    await use('criar_ideia', { ideia: 'Vaso torto' })
    const [idea] = (await use<{ ideias: Row[] }>('listar_ideias')).ideias
    expect(idea).toMatchObject({ ideia: 'Vaso torto', etapa: 'capturada' })
    const answers = { para_quem: 'A feira', falta_descobrir: 'O preço', primeiro_passo: 'Fazer um de teste' }
    expect(await use('mudar_ideia', { id: idea?.id, ...answers })).toMatchObject({
      ideia: { etapa: 'planejada', primeiro_passo: 'Fazer um de teste' },
    })
    expect((await use<{ ideias: Row[] }>('buscar', { texto: 'preco' })).ideias).toHaveLength(1)
    await use('salvar_link', { endereco: 'https://exemplo.test/como-soprar-vidro?utm_source=x' })
    expect(
      await use('salvar_link', { endereco: 'http://www.exemplo.test/como-soprar-vidro/' }),
    ).toHaveProperty('ja_estava')
    const [link] = (await use<{ links: Row[] }>('listar_links')).links
    expect(
      await use('mudar_link', { id: link?.id, situacao: 'lido', o_que_ficou: 'O sopro é curto.' }),
    ).toMatchObject({ link: { situacao: 'lido', o_que_ficou: 'O sopro é curto.' } })
    expect((await use<{ links: Row[] }>('buscar', { texto: 'sopro curto' })).links).toHaveLength(1)
  })

  await test.step('o que ele não faz', async () => {
    expect(await refused('criar_tarefa', { titulo: 'x', espaco: 'Lua' })).toContain('Existem:')
    expect(await refused('ver_agenda', { de: day(), ate: day(90) })).toContain('62 dias')
    expect(await use('buscar', { texto: 'só minha' })).toHaveProperty('nada')
    // Texto com sinais da consulta é só texto.
    expect(await use('buscar', { texto: 'zz"),or(title.neq.zz' })).toHaveProperty('nada')
  })
})
