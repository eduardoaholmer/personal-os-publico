import { addDays, weekdayName } from '../../../../src/lib/dates.ts'
import { describeRule } from '../../../../src/lib/recurrence.ts'
import { eventsIn, GOOGLE_ONLY, viewEvent } from './agenda.ts'
import { searchWords, tidy } from './context.ts'
import { matching } from './db.ts'
import { day, must, text } from './fields.ts'
import { IDEA, type Idea, LINK, type SavedLink, viewIdea, viewLink } from './keep.ts'
import { habitsOn, mealsIn } from './life.ts'
import { type Note, NOTE, viewNote } from './notes.ts'
import { comingUp } from './projects.ts'
import { dueDay, dueUntil, isLate, type Task, TASK, viewTask } from './tasks.ts'
import { tool } from './tool.ts'

/** Do dia em si, e o que está em volta dele. */
const OF_DAY = {
  eventos: 'eventos',
  tarefas_do_dia: 'tarefas para o dia',
  habitos: 'hábitos',
  refeicoes: 'refeições planejadas',
}
const AROUND = {
  atrasadas_de_antes: 'tarefas atrasadas',
  em_andamento: 'tarefas em andamento',
  marcos_ate_7_dias: 'marcos até 7 dias depois',
  decisoes_ate_7_dias: 'decisões até 7 dias depois',
}
type Section = keyof typeof OF_DAY | keyof typeof AROUND

/** Campo vazio não vai na resposta, e sem isto o Claude não sabe se está vazio ou se faltou olhar. */
function whatIsEmpty(sections: Partial<Record<Section, unknown[]>>): string | null {
  const empty = Object.entries({ ...OF_DAY, ...AROUND }).filter(
    ([key]) => sections[key as Section]?.length === 0,
  )
  if (!empty.length) return null
  const list = new Intl.ListFormat('pt-BR').format(empty.map(([, name]) => name))
  const free = Object.keys(OF_DAY).every((key) => sections[key as Section]?.length === 0)
  return `${free ? 'Nada marcado para este dia: sem' : 'Sem'} ${list}.`
}

const readDay = tool({
  name: 'ver_dia',
  title: 'Ver o dia',
  description: `O resumo de um dia: agenda, tarefas, o que está atrasado, hábitos, refeições, e marcos e decisões dos próximos 7 dias. Comece por aqui para "como está meu dia". ${GOOGLE_ONLY}`,
  kind: 'read',
  fields: { dia: day('O dia (padrão hoje)') },
  async run(args, ctx) {
    const on = args.dia ?? ctx.today
    const [events, tasks, doing, habits, meals, ahead] = await Promise.all([
      eventsIn(on, on, ctx),
      dueUntil(on, ctx),
      ctx.db.select<Task>(
        'tasks',
        TASK,
        { status: 'in.(doing,review)', parent_id: 'is.null', workspace_id: ctx.inSpaces() },
        { order: 'position', limit: 50 },
      ),
      habitsOn(on, ctx),
      mealsIn(on, on, ctx),
      comingUp(addDays(on, 7), ctx),
    ])
    const view = (task: Task) => viewTask(task, ctx, ahead.projects)
    const today = on === ctx.today
    const forDay = tasks.filter((task) => dueDay(task, ctx) === on)
    const sections = {
      eventos: events.map((one) => viewEvent(one.event, one.day, ctx)),
      tarefas_do_dia: forDay.map(view),
      ...(today
        ? {
            atrasadas_de_antes: tasks.filter((task) => isLate(task, ctx) && !forDay.includes(task)).map(view),
            em_andamento: doing.filter((task) => !tasks.includes(task)).map(view),
          }
        : {}),
      habitos: habits,
      refeicoes: meals[0]?.refeicoes ?? [],
      marcos_ate_7_dias: ahead.milestones,
      decisoes_ate_7_dias: ahead.decisions,
    }
    return {
      dia: on,
      semana: weekdayName(on),
      ...(today ? { agora: ctx.timeOf(ctx.now.toISOString()) } : { hoje: ctx.today }),
      ...tidy({ ...sections, nada: whatIsEmpty(sections) }),
      aviso: GOOGLE_ONLY,
    }
  },
})

type Found = {
  id: string
  title: string
  workspace_id: string
  recurrence: string | null
  starts_on: string | null
  starts_at: string | null
}

const search = tool({
  name: 'buscar',
  title: 'Buscar em tudo',
  description:
    'Procura palavras em tarefas, projetos, notas, eventos, ideias e links, com ou sem acento. Traz até 15 de cada.',
  kind: 'read',
  fields: { texto: must(text('O que procurar', 100)) },
  async run(args, ctx) {
    const words = searchWords(args.texto)
    const [workspace_id, limit] = [ctx.inSpaces(), 15]
    const recent = { order: 'updated_at.desc', limit }
    const [projects, tasks, notes, events, ideas, links] = await Promise.all([
      ctx.projects(),
      ctx.db.select<Task>('tasks', TASK, { workspace_id, and: matching(words, ['title', 'notes']) }, recent),
      ctx.db.select<Note>(
        'notes',
        NOTE,
        { workspace_id, and: matching(words, ['title', 'content']) },
        recent,
      ),
      ctx.db.select<Found>(
        'events',
        'id,title,workspace_id,recurrence,starts_on,starts_at',
        { workspace_id, and: matching(words, ['title', 'location', 'notes']) },
        recent,
      ),
      ctx.db.select<Idea>(
        'ideas',
        IDEA,
        {
          workspace_id,
          and: matching(words, ['title', 'notes', 'for_whom', 'to_find_out', 'first_step']),
        },
        recent,
      ),
      ctx.db.select<SavedLink>(
        'saved_links',
        LINK,
        { workspace_id, and: matching(words, ['title', 'url', 'notes', 'takeaway']) },
        recent,
      ),
    ])
    const found = await ctx.db.select<{ id: string }>('projects', 'id', {
      archived_at: 'is.null',
      workspace_id,
      and: matching(words, ['name', 'description']),
    })
    const out = tidy({
      projetos: projects
        .filter((project) => found.some((one) => one.id === project.id))
        .map((project) => ({
          id: project.id,
          nome: project.name,
          abrir: ctx.link(`/projetos/${project.id}`),
        })),
      tarefas: tasks.map((task) => viewTask(task, ctx, projects)),
      eventos: events.map((event) =>
        tidy({
          id: event.id,
          titulo: event.title,
          dia: event.starts_on ?? (event.starts_at ? ctx.dayOf(event.starts_at) : null),
          repete: event.recurrence ? describeRule(event.recurrence) : null,
          abrir: ctx.link(`/agenda?evento=${event.id}`),
        }),
      ),
      notas: notes.map((note) => viewNote(note, ctx)),
      ideias: ideas.map((idea) => viewIdea(idea, ctx)),
      links: links.map((link) => viewLink(link, ctx)),
    })
    return Object.keys(out).length ? out : { nada: `Nada com "${args.texto}".` }
  },
})

export const dayTools = [readDay, search]
