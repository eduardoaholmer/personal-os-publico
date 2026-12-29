import { type Snapshot } from '../github/snapshot.ts'
import { type Context, tidy } from './context.ts'
import { type Project } from './context.ts'
import { anyOf } from './db.ts'
import { must, text } from './fields.ts'
import { type Note, NOTE, viewNote } from './notes.ts'
import { type Task, TASK, viewTask } from './tasks.ts'
import { tool } from './tool.ts'

type Milestone = {
  id: string
  project_id: string
  name: string
  due_on: string | null
  completed_at: string | null
  position: number
}
type Decision = {
  id: string
  project_id: string
  milestone_id: string | null
  question: string
  options: string[]
  choice: string | null
  reason: string
  due_on: string | null
  decided_at: string | null
}
type Repo = Pick<Snapshot, 'releases' | 'ahead' | 'pulls'> & {
  full_name: string
  environment: string | null
  site_url: string | null
  read_at: string | null
  lost_at: string | null
}
type Linked = Task & { pull_number: number | null }
type Counted = { project_id: string; completed_at: string | null }

const MILESTONE = 'id,project_id,name,due_on,completed_at,position'
const DECISION = 'id,project_id,milestone_id,question,options,choice,reason,due_on,decided_at'
const REPO = 'full_name,environment,site_url,releases,ahead,pulls,read_at,lost_at'
const STATUS: Record<string, string> = {
  planning: 'planejamento',
  active: 'ativo',
  paused: 'pausado',
  done: 'concluído',
}

/** Feitos primeiro, depois os abertos pela data; sem data, no fim. Como em toda tela do app. */
const inOrder = (all: Milestone[]) => {
  const dayOf = (m: Milestone) => m.due_on ?? m.completed_at?.slice(0, 10) ?? '9999'
  return [...all].sort(
    (a, b) =>
      Number(!a.completed_at) - Number(!b.completed_at) ||
      dayOf(a).localeCompare(dayOf(b)) ||
      a.position - b.position,
  )
}

/** Progresso real: marcos concluídos ou, sem marcos, tarefas concluídas (sem as subtarefas). */
function progress(milestones: Milestone[], tasks: Counted[]) {
  const from = milestones.length ? milestones : tasks
  if (!from.length) return null
  const done = from.filter((one) => one.completed_at).length
  return {
    percentual: Math.round((done / from.length) * 100),
    conta: `${done} de ${from.length} ${milestones.length ? 'marcos' : 'tarefas'}`,
  }
}

const milestonesOf = (ids: string[], ctx: Context) =>
  ctx.db.select<Milestone>('milestones', MILESTONE, { project_id: anyOf(ids) })
const decisionsOf = (ids: string[], ctx: Context) =>
  ctx.db.select<Decision>('project_decisions', DECISION, { project_id: anyOf(ids) }, { order: 'created_at' })

const viewMilestone = (one: Milestone, ctx: Context) =>
  tidy({
    marco: one.name,
    dia: one.due_on,
    concluido_em: one.completed_at ? ctx.dayOf(one.completed_at) : null,
    atrasado: Boolean(!one.completed_at && one.due_on && one.due_on < ctx.today),
  })

/** Marcos e decisões em aberto com data até o dia: o resumo do dia mostra. */
export async function comingUp(until: string, ctx: Context) {
  const projects = await ctx.projects()
  const ids = projects.map((project) => project.id)
  const nameOf = (id: string) => projects.find((project) => project.id === id)?.name
  const [milestones, decisions] = await Promise.all([
    ctx.db.select<Milestone>('milestones', MILESTONE, {
      project_id: anyOf(ids),
      completed_at: 'is.null',
      due_on: `lte.${until}`,
    }),
    ctx.db.select<Decision>('project_decisions', DECISION, {
      project_id: anyOf(ids),
      decided_at: 'is.null',
      due_on: `lte.${until}`,
    }),
  ])
  return {
    projects,
    milestones: inOrder(milestones).map((one) => ({
      ...viewMilestone(one, ctx),
      projeto: nameOf(one.project_id),
    })),
    decisions: decisions.map((one) => ({
      decidir: one.question,
      dia: one.due_on,
      projeto: nameOf(one.project_id),
    })),
  }
}

const viewProject = (project: Project, milestones: Milestone[], tasks: Counted[], ctx: Context) => {
  const next = inOrder(milestones).find((one) => !one.completed_at)
  return tidy({
    id: project.id,
    nome: project.name,
    situacao: STATUS[project.status] ?? project.status,
    espaco: ctx.spaceName(project.workspace_id),
    progresso: progress(milestones, tasks),
    tarefas_abertas: tasks.filter((task) => !task.completed_at).length,
    proximo_marco: next && viewMilestone(next, ctx),
    abrir: ctx.link(`/projetos/${project.id}`),
  })
}

/** O repositório ligado, como o app o leu por último: só títulos, horas e resultados. */
function viewCode(repo: Repo, tasks: Linked[], ctx: Context) {
  const when = (iso: string) => `${ctx.dayOf(iso)} ${ctx.timeOf(iso)}`
  const live = repo.releases.find((one) => one.state === 'live')
  const last = repo.releases.at(-1)
  const brought = [...repo.ahead, ...repo.releases.toReversed().flatMap((one) => one.commits)]
  return tidy({
    repositorio: repo.full_name,
    aviso: repo.lost_at ? 'O app perdeu o acesso ao repositório; isto é da última leitura.' : null,
    lido_em: repo.read_at && when(repo.read_at),
    site: repo.site_url,
    no_ar_desde: live && when(live.at),
    ultima_publicacao:
      last?.state === 'failed' ? 'falhou' : last?.state === 'running' ? 'em andamento' : null,
    prs_abertos: repo.pulls.map((pull) =>
      tidy({
        numero: pull.number,
        titulo: pull.title,
        rascunho: pull.draft,
        em_conflito: pull.conflict,
        testes: pull.checks.length
          ? `${pull.checks.filter((one) => one.state === 'ok').length} de ${pull.checks.length} passaram`
          : null,
        falhou_em: pull.checks.filter((one) => one.state === 'fail').map((one) => one.name),
        tarefa: tasks.find((task) => task.pull_number === pull.number)?.title,
      }),
    ),
    ultimos_commits: brought.slice(0, 10).map((one) => ({ titulo: one.title, em: when(one.at) })),
  })
}

const listProjects = tool({
  name: 'listar_projetos',
  title: 'Listar projetos',
  description: 'Os projetos, com o progresso contado do que foi concluído e o próximo marco.',
  kind: 'read',
  fields: { espaco: text('Nome do espaço', 80) },
  async run(args, ctx) {
    const space = args.espaco === undefined ? undefined : ctx.target(args.espaco).id
    const projects = (await ctx.projects()).filter((project) => !space || project.workspace_id === space)
    const ids = projects.map((project) => project.id)
    const [milestones, tasks] = await Promise.all([
      milestonesOf(ids, ctx),
      ctx.db.select<Counted>('tasks', 'project_id,completed_at', {
        project_id: anyOf(ids),
        parent_id: 'is.null',
      }),
    ])
    return {
      projetos: projects.map((project) =>
        viewProject(
          project,
          milestones.filter((one) => one.project_id === project.id),
          tasks.filter((one) => one.project_id === project.id),
          ctx,
        ),
      ),
    }
  },
})

const readProject = tool({
  name: 'ver_projeto',
  title: 'Ver projeto',
  description:
    'Um projeto por dentro: marcos, tarefas abertas, decisões, notas ligadas, links e, se houver repositório, o que está no ar e os PRs.',
  kind: 'read',
  fields: { projeto: must(text('Nome ou id do projeto', 120)) },
  async run(args, ctx) {
    const project = await ctx.project(args.projeto)
    const only = `eq.${project.id}`
    const [milestones, decisions, tasks, cited, repos] = await Promise.all([
      milestonesOf([project.id], ctx),
      decisionsOf([project.id], ctx),
      ctx.db.select<Linked>(
        'tasks',
        `${TASK},pull_number`,
        { project_id: only, parent_id: 'is.null' },
        { order: 'due_at,position' },
      ),
      ctx.db.select<{ source_id: string }>('entity_links', 'source_id', {
        deleted_at: undefined,
        source_type: 'eq.note',
        target_type: 'eq.project',
        target_id: only,
      }),
      ctx.db.select<Repo>('project_repos', REPO, { deleted_at: undefined, project_id: only }),
    ])
    const notes = cited.length
      ? await ctx.db.select<Note>('notes', NOTE, { id: anyOf(cited.map((one) => one.source_id)) })
      : []
    const open = tasks.filter((task) => !task.completed_at)
    const milestoneName = (id: string | null) => milestones.find((one) => one.id === id)?.name
    return {
      ...viewProject(project, milestones, tasks as Counted[], ctx),
      ...tidy({
        descricao: project.description,
        ferramentas: project.stack,
        links: project.links,
        marcos: inOrder(milestones).map((one) => viewMilestone(one, ctx)),
        tarefas: open.slice(0, 100).map((task) => ({
          ...viewTask(task, ctx),
          ...tidy({ marco: milestoneName(task.milestone_id) }),
        })),
        decisoes: decisions.map((one) =>
          tidy({
            duvida: one.question,
            opcoes: one.options,
            escolha: one.choice,
            motivo: one.reason,
            decidida_em: one.decided_at ? ctx.dayOf(one.decided_at) : null,
            decidir_ate: one.decided_at ? null : one.due_on,
            marco: milestoneName(one.milestone_id),
          }),
        ),
        notas: notes.map((note) => viewNote(note, ctx)),
        codigo: repos[0] && viewCode(repos[0], tasks, ctx),
      }),
    }
  },
})

export const projectTools = [listProjects, readProject]
