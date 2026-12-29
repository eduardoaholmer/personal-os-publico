import { dueDay, type Task } from '@/features/tasks'
import { daysBetween, localDateKey } from '@/lib/dates'

import { failureOf, type Repo } from './code'
import { sortMilestones } from './progress'
import { type Milestone, type Project } from './types'

export type Clock = { now: Date; today: string; timeZone: string }

/** Um projeto em andamento há tantos dias sem novidade ganha o aviso na lista. */
export const QUIET_DAYS = 14
/** Projeto novo já nasce com limite; os que existiam ficam como estão. */
export const NEW_PROJECT_LIMIT = 3

export type ProjectView = {
  project: Project
  /** Feitos primeiro, depois os abertos pela data. */
  milestones: Milestone[]
  /** Sem subtarefas nem lixeira. */
  tasks: Task[]
  open: Task[]
  nextMilestone?: Milestone
  nextTask?: Task
  /** O dia da última novidade: criar ou concluir uma tarefa ou um marco, ou algo andar no código. */
  lastNews: string
  /** Dias parado, só quando passou do limite; senão, zero. */
  quietDays: number
  /** A última publicação do código não foi ao ar. */
  codeFailed: boolean
}

/** O que a lista e a página precisam saber de um projeto. */
export function viewProject(
  project: Project,
  allMilestones: Milestone[],
  allTasks: Task[],
  clock: Clock,
  repo?: Repo,
): ProjectView {
  const milestones = sortMilestones(allMilestones.filter((m) => m.project_id === project.id && !m.deleted_at))
  const tasks = allTasks.filter((t) => t.project_id === project.id && !t.parent_id && !t.deleted_at)
  const ids = new Set(tasks.map((t) => t.id))
  const parts = allTasks.filter((t) => t.parent_id && ids.has(t.parent_id) && !t.deleted_at)
  const code = repo?.moved_at ? [{ created_at: repo.moved_at }] : []
  const lastNews = lastNewsOf([project, ...milestones, ...tasks, ...parts, ...code], clock)
  const quiet = daysBetween(lastNews, clock.today)
  return {
    project,
    milestones,
    tasks,
    open: tasks.filter((t) => !t.completed_at),
    nextMilestone: milestones.find((m) => !m.completed_at),
    nextTask: nextTaskOf(tasks, clock.timeZone),
    lastNews,
    quietDays: project.status === 'active' && !project.archived_at && quiet >= QUIET_DAYS ? quiet : 0,
    codeFailed: failureOf(repo) !== undefined,
  }
}

/** O projeto como ficaria com um marco em outro dia. */
export function withDay(view: ProjectView, { id, day }: { id: string; day: string }): ProjectView {
  const milestones = sortMilestones(view.milestones.map((m) => (m.id === id ? { ...m, due_on: day } : m)))
  return { ...view, milestones, nextMilestone: milestones.find((m) => !m.completed_at) }
}

type Dated = { created_at: string; completed_at?: string | null }

function lastNewsOf(items: Dated[], { timeZone }: Clock): string {
  const last = items
    .flatMap((item) => [item.created_at, item.completed_at ?? ''])
    .filter(Boolean)
    .reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a))
  return localDateKey(new Date(last), timeZone)
}

/** A próxima tarefa: o que já está em andamento, depois o prazo mais perto, depois a ordem do quadro. */
export function nextTaskOf(tasks: Task[], timeZone: string): Task | undefined {
  const day = (t: Task) => dueDay(t, timeZone) ?? '9999'
  return tasks
    .filter((t) => !t.completed_at)
    .sort(
      (a, b) =>
        Number(b.status === 'doing') - Number(a.status === 'doing') ||
        day(a).localeCompare(day(b)) ||
        a.position - b.position ||
        a.created_at.localeCompare(b.created_at),
    )[0]
}

const FAR = '9999'
const nextDay = (view: ProjectView) => view.nextMilestone?.due_on ?? FAR

/** Pausados no fim; antes deles, quem tem o marco mais perto. */
export const sortViews = (views: ProjectView[]): ProjectView[] =>
  [...views].sort(
    (a, b) =>
      Number(a.project.status === 'paused') - Number(b.project.status === 'paused') ||
      nextDay(a).localeCompare(nextDay(b)) ||
      a.project.position - b.project.position,
  )

/** Encerrado é o que foi arquivado ou concluído: sai da lista, sem sumir. */
export const isClosed = (project: Project) => Boolean(project.archived_at) || project.status === 'done'

/** O marco mais perto entre os projetos que andam, e quantos outros caem até uma semana depois dele. */
export function nearestMilestone(
  views: ProjectView[],
): { view: ProjectView; milestone: Milestone; day: string; soonAfter: number } | null {
  const moving = views.filter((v) => v.project.status !== 'paused')
  const dated = moving
    .flatMap((view) =>
      view.milestones.flatMap((m) =>
        m.completed_at || !m.due_on ? [] : [{ view, milestone: m, day: m.due_on }],
      ),
    )
    .sort((a, b) => a.day.localeCompare(b.day))
  const [first, ...others] = dated
  if (!first) return null
  return { ...first, soonAfter: others.filter((o) => daysBetween(first.day, o.day) <= 7).length }
}
