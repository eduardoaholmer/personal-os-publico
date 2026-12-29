import { addDays, localTime, zonedToUtc } from '../../../../src/lib/dates.ts'
import { describeRule, nextOccurrence } from '../../../../src/lib/recurrence.ts'
import { type Context, cut, type Project, searchWords, tidy } from './context.ts'
import { matching } from './db.ts'
import { choice, day, flag, hour, id, integer, must, Refusal, text } from './fields.ts'
import { tool } from './tool.ts'

export type Task = {
  id: string
  workspace_id: string
  project_id: string | null
  milestone_id: string | null
  course_id: string | null
  parent_id: string | null
  title: string
  notes: string
  status: 'todo' | 'doing' | 'review' | 'done'
  priority: 'low' | 'medium' | 'high'
  due_at: string | null
  has_time: boolean
  recurrence: string | null
  remind_before: number | null
  remind_before_2: number | null
  position: number
  completed_at: string | null
}

export const TASK =
  'id,workspace_id,project_id,milestone_id,course_id,parent_id,title,notes,status,priority,due_at,has_time,recurrence,remind_before,remind_before_2,position,completed_at'

const STATUS = { todo: 'a fazer', doing: 'em andamento', review: 'em revisão', done: 'feita' } as const
const PRIORITY = { low: 'baixa', medium: 'média', high: 'alta' } as const
const keyOf = <K extends string>(labels: Record<K, string>, label: string) =>
  (Object.keys(labels) as K[]).find((key) => labels[key] === label) as K

export const REPEATS = ['todo dia', 'dias úteis', 'toda semana', 'todo mês', 'todo ano'] as const
const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** A mesma regra que o app monta a partir do dia escolhido. */
export function ruleFor(repeat: (typeof REPEATS)[number], from: string): string {
  switch (repeat) {
    case 'todo dia':
      return 'FREQ=DAILY'
    case 'dias úteis':
      return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
    case 'toda semana':
      return `FREQ=WEEKLY;BYDAY=${WEEKDAY_CODES[new Date(`${from}T00:00:00Z`).getUTCDay()]}`
    case 'todo mês':
      return `FREQ=MONTHLY;BYMONTHDAY=${Number(from.slice(8, 10))}`
    case 'todo ano':
      return 'FREQ=YEARLY'
  }
}

/** Dia do prazo. Sem hora, é a data guardada, que não muda com o fuso. */
export const dueDay = (task: Pick<Task, 'due_at' | 'has_time'>, ctx: Context) =>
  task.due_at ? (task.has_time ? ctx.dayOf(task.due_at) : task.due_at.slice(0, 10)) : null

export function isLate(task: Task, ctx: Context): boolean {
  if (!task.due_at || task.completed_at) return false
  if (task.has_time) return Date.parse(task.due_at) < ctx.now.getTime()
  return task.due_at.slice(0, 10) < ctx.today
}

export const viewTask = (task: Task, ctx: Context, projects: Project[] = [], notes = 200) =>
  tidy({
    id: task.id,
    titulo: task.title,
    situacao: STATUS[task.status],
    prioridade: PRIORITY[task.priority],
    dia: dueDay(task, ctx),
    hora: task.has_time && task.due_at ? ctx.timeOf(task.due_at) : null,
    atrasada: isLate(task, ctx),
    repete: task.recurrence ? describeRule(task.recurrence) : null,
    concluida_em: task.completed_at ? ctx.dayOf(task.completed_at) : null,
    espaco: ctx.spaceName(task.workspace_id),
    projeto: projects.find((p) => p.id === task.project_id)?.name,
    observacoes: cut(task.notes, notes),
    abrir: ctx.link(`/tarefas?tarefa=${task.id}`),
  })

const dueFor = (on: string | undefined, at: string | undefined, ctx: Context) => ({
  due_at: on ? (at ? zonedToUtc(on, at, ctx.timeZone).toISOString() : `${on}T00:00:00.000Z`) : null,
  has_time: Boolean(on && at),
})

/** Abertas com prazo até o dia, já com o dia contado no fuso da pessoa. */
export async function dueUntil(until: string, ctx: Context): Promise<Task[]> {
  const rows = await ctx.db.select<Task>(
    'tasks',
    TASK,
    {
      completed_at: 'is.null',
      parent_id: 'is.null',
      due_at: `lt.${addDays(until, 2)}T00:00:00Z`,
      workspace_id: ctx.inSpaces(),
    },
    { order: 'due_at,position' },
  )
  return rows.filter((task) => (dueDay(task, ctx) ?? '9999') <= until)
}

const listTasks = tool({
  name: 'listar_tarefas',
  title: 'Listar tarefas',
  description:
    'Lista tarefas abertas (padrão) ou feitas. Os filtros somam. Para as feitas, "de" e "ate" valem para o dia em que foram concluídas.',
  kind: 'read',
  fields: {
    situacao: choice('Quais listar', ['abertas', 'feitas']),
    espaco: text('Nome do espaço', 80),
    projeto: text('Nome ou id do projeto', 120),
    prioridade: choice('Só desta prioridade', ['baixa', 'média', 'alta']),
    de: day('A partir deste dia'),
    ate: day('Até este dia'),
    atrasadas: flag('Só as que já passaram do prazo'),
    sem_data: flag('Só as que não têm prazo'),
    texto: text('Palavras no título ou nas observações', 100),
    limite: integer('Quantas mostrar (padrão 50)', 1, 200),
  },
  async run(args, ctx) {
    const done = args.situacao === 'feitas'
    if (done && (args.atrasadas || args.sem_data))
      throw new Refusal('"atrasadas" e "sem_data" só valem para as tarefas abertas.')
    const projects = await ctx.projects()
    const project = args.projeto === undefined ? undefined : await ctx.project(args.projeto)
    const column = done ? 'completed_at' : 'due_at'
    // Um dia de folga de cada lado: o dia certo é conferido abaixo, no fuso da pessoa.
    const range = [
      ...(args.de ? [`gte.${addDays(args.de, -1)}T00:00:00Z`] : []),
      ...(args.ate ? [`lt.${addDays(args.ate, 2)}T00:00:00Z`] : []),
    ]
    const rows = await ctx.db.select<Task>(
      'tasks',
      TASK,
      {
        parent_id: 'is.null',
        workspace_id: ctx.inSpaces(args.espaco),
        project_id: project && `eq.${project.id}`,
        priority: args.prioridade && `eq.${keyOf(PRIORITY, args.prioridade)}`,
        completed_at: done ? ['not.is.null', ...range] : 'is.null',
        ...(done ? {} : { due_at: args.sem_data ? 'is.null' : range }),
        and: args.texto && matching(searchWords(args.texto), ['title', 'notes']),
      },
      { order: done ? 'completed_at.desc' : 'due_at.asc.nullslast,position' },
    )
    const kept = rows.filter((task) => {
      const on = done ? ctx.dayOf(task.completed_at ?? '') : dueDay(task, ctx)
      if (args.de && (!on || on < args.de)) return false
      if (args.ate && (!on || on > args.ate)) return false
      return !args.atrasadas || isLate(task, ctx)
    })
    const shown = kept.slice(0, args.limite ?? 50)
    return {
      total: kept.length,
      ...(kept.length > shown.length
        ? { mostradas: shown.length, por: column === 'due_at' ? 'prazo' : 'conclusão' }
        : {}),
      tarefas: shown.map((task) => viewTask(task, ctx, projects)),
    }
  },
})

const readTask = tool({
  name: 'ver_tarefa',
  title: 'Ver tarefa',
  description: 'Uma tarefa inteira, com as observações completas e as subtarefas.',
  kind: 'read',
  fields: { id: must(id('O id da tarefa')) },
  async run(args, ctx) {
    const [task, parts, projects] = await Promise.all([
      ctx.db.one<Task>('tasks', TASK, args.id),
      ctx.db.select<Task>('tasks', TASK, { parent_id: `eq.${args.id}` }, { order: 'position' }),
      ctx.projects(),
    ])
    if (!task) throw new Refusal('Esta tarefa não existe mais.')
    return {
      ...viewTask(task, ctx, projects, 20_000),
      subtarefas: parts.map((part) => ({ id: part.id, titulo: part.title, situacao: STATUS[part.status] })),
    }
  },
})

const addTask = tool({
  name: 'criar_tarefa',
  title: 'Criar tarefa',
  description:
    'Cria uma tarefa. Só o título é obrigatório. Sem espaço, vai para o primeiro; com projeto, para o espaço dele.',
  kind: 'add',
  fields: {
    titulo: must(text('O que fazer', 500)),
    dia: day('Prazo'),
    hora: hour('Hora do prazo; precisa do dia'),
    prioridade: choice('Prioridade (padrão média)', ['baixa', 'média', 'alta']),
    espaco: text('Nome do espaço', 80),
    projeto: text('Nome ou id do projeto', 120),
    observacoes: text('Observações', 20_000),
    repete: choice('Repetição; precisa do dia', REPEATS),
    avisar_minutos_antes: integer('Aviso no celular, em minutos antes; precisa do dia e da hora', 0, 43_200),
    subtarefa_de: id('Id da tarefa principal, se for uma subtarefa'),
  },
  async run(args, ctx) {
    if (!args.dia && (args.hora || args.repete)) throw new Refusal('Hora e repetição precisam do dia.')
    if (args.avisar_minutos_antes !== undefined && !args.hora)
      throw new Refusal('O aviso precisa do dia e da hora.')
    const parent = args.subtarefa_de ? await ctx.db.one<Task>('tasks', TASK, args.subtarefa_de) : undefined
    if (args.subtarefa_de && !parent) throw new Refusal('A tarefa principal não existe mais.')
    if (parent?.parent_id) throw new Refusal('Uma subtarefa não tem subtarefas.')
    if (parent && args.repete) throw new Refusal('Uma subtarefa não se repete.')
    const project = args.projeto === undefined ? undefined : await ctx.project(args.projeto)
    const saved = await ctx.db.insert<Task>('tasks', {
      title: args.titulo,
      workspace_id: parent?.workspace_id ?? project?.workspace_id ?? ctx.target(args.espaco).id,
      project_id: parent ? parent.project_id : (project?.id ?? null),
      parent_id: parent?.id ?? null,
      priority: keyOf(PRIORITY, args.prioridade ?? 'média'),
      notes: args.observacoes ?? '',
      ...dueFor(args.dia, args.hora, ctx),
      recurrence: args.repete && args.dia ? ruleFor(args.repete, args.dia) : null,
      remind_before: args.avisar_minutos_antes ?? null,
      position: ctx.now.getTime(),
    })
    return { criada: viewTask(saved, ctx, project ? [project] : []) }
  },
})

const changeTask = tool({
  name: 'mudar_tarefa',
  title: 'Mudar tarefa',
  description:
    'Muda uma tarefa: conclui, reabre, remarca, troca título, prioridade ou projeto, ou acrescenta observações. Só o que for enviado muda. Concluir uma tarefa que se repete cria a próxima.',
  kind: 'change',
  fields: {
    id: must(id('O id da tarefa')),
    situacao: choice('Nova situação', ['a fazer', 'em andamento', 'em revisão', 'feita']),
    titulo: text('Novo título', 500),
    dia: day('Novo prazo'),
    hora: hour('Nova hora do prazo'),
    sem_hora: flag('Verdadeiro tira a hora e deixa só o dia'),
    prioridade: choice('Nova prioridade', ['baixa', 'média', 'alta']),
    projeto: text('Nome ou id do projeto', 120),
    acrescentar_observacoes: text('Texto que entra no fim das observações', 10_000),
  },
  async run({ id: taskId, ...args }, ctx) {
    const task = await ctx.db.one<Task>('tasks', TASK, taskId)
    if (!task) throw new Refusal('Esta tarefa não existe mais.')
    if (!Object.keys(args).length) throw new Refusal('Diga o que mudar.')
    if (args.hora && args.sem_hora) throw new Refusal('Escolha entre "hora" e "sem_hora".')
    const patch: Record<string, unknown> = {}

    if (args.titulo) patch.title = args.titulo
    if (args.prioridade) patch.priority = keyOf(PRIORITY, args.prioridade)
    if (args.acrescentar_observacoes) {
      const notes = [task.notes.trimEnd(), args.acrescentar_observacoes].filter(Boolean).join('\n\n')
      if (notes.length > 20_000) throw new Refusal('As observações desta tarefa já estão no limite.')
      patch.notes = notes
    }
    if (args.dia || args.hora || args.sem_hora) {
      const on = args.dia ?? dueDay(task, ctx)
      if (!on) throw new Refusal('Esta tarefa não tem dia. Diga o dia também.')
      const before = task.has_time && task.due_at ? ctx.timeOf(task.due_at) : undefined
      Object.assign(patch, dueFor(on, args.sem_hora ? undefined : (args.hora ?? before), ctx))
      if (args.sem_hora) Object.assign(patch, { remind_before: null, remind_before_2: null })
    }
    if (args.projeto) {
      if (task.parent_id) throw new Refusal('Uma subtarefa segue o projeto da tarefa principal.')
      const project = await ctx.project(args.projeto)
      if (project.id !== task.project_id)
        Object.assign(patch, {
          project_id: project.id,
          workspace_id: project.workspace_id,
          milestone_id: null,
        })
    }
    const status = args.situacao && keyOf(STATUS, args.situacao)
    const finishing = status === 'done' && task.status !== 'done'
    if (status && status !== task.status)
      Object.assign(patch, { status, completed_at: status === 'done' ? ctx.now.toISOString() : null })
    if (!Object.keys(patch).length)
      return { sem_mudanca: true, tarefa: viewTask(task, ctx, await ctx.projects()) }

    // Concluir vale uma vez só: se outro aparelho já concluiu, a próxima não nasce em dobro.
    const [saved] = await ctx.db.update<Task>(
      'tasks',
      { id: `eq.${task.id}`, ...(finishing ? { status: 'neq.done' } : {}) },
      patch,
    )
    if (!saved) throw new Refusal('A tarefa mudou no app agora há pouco. Consulte de novo antes de mudar.')
    let next: Task | undefined
    try {
      if (finishing) next = await spawnNext(saved, ctx)
    } catch (error) {
      // Sem a próxima, a série acabaria aqui: a tarefa volta a ficar aberta.
      const { status: before, completed_at } = task
      await ctx.db.update('tasks', { id: `eq.${task.id}` }, { status: before, completed_at })
      throw error
    }
    const projects = await ctx.projects()
    return {
      tarefa: viewTask(saved, ctx, projects),
      ...(next ? { proxima: viewTask(next, ctx, projects) } : {}),
    }
  },
})

/** Concluiu uma que se repete: a próxima nasce com os mesmos dados, no próximo dia da regra. */
async function spawnNext(task: Task, ctx: Context): Promise<Task | undefined> {
  const due = dueDay(task, ctx)
  if (!task.recurrence || !task.due_at || !due || task.parent_id) return undefined
  const next = nextOccurrence(task.recurrence, due, ctx.today)
  if (!next) return undefined
  const { workspace_id, project_id, milestone_id, course_id, title, notes, priority, recurrence, position } =
    task
  return ctx.db.insert<Task>('tasks', {
    ...{ workspace_id, project_id, milestone_id, course_id, title, notes, priority, recurrence, position },
    remind_before: task.remind_before,
    remind_before_2: task.remind_before_2,
    ...dueFor(next, task.has_time ? localTime(new Date(task.due_at), ctx.timeZone) : undefined, ctx),
  })
}

export const taskTools = [listTasks, readTask, addTask, changeTask]
