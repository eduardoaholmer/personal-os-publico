import { failureOf, type Milestone, type Project, type Repo, sayCode } from '@/features/projects'
import { type Task } from '@/features/tasks'
import { daysBetween, localDateKey } from '@/lib/dates'
import { type Notice } from '@/lib/notice'

import { count, dueText, SOON_DAYS } from './labels'

/** Tarefa em andamento sem nenhuma mudança por uma semana está parada. */
const STALLED_DAYS = 7
const SHOWN = 3

/** O próximo marco de cada projeto, quando está perto ou já passou. */
export function milestoneNotices(
  projects: Array<{ project: Project; next?: Milestone }>,
  open: Task[],
  today: string,
): Notice[] {
  return projects.flatMap(({ project, next }) => {
    if (project.status === 'paused' || !next?.due_on || daysBetween(today, next.due_on) > SOON_DAYS) return []
    const left = open.filter((task) => task.project_id === project.id).length
    return [
      {
        key: `milestone:${next.id}`,
        text: `${next.name} ${dueText(next.due_on, today)}`,
        detail: left
          ? `${project.name}, com ${count(left, 'tarefa aberta', 'tarefas abertas')}`
          : project.name,
        day: next.due_on,
        action: { label: 'Ver', to: `/projetos/${project.id}` },
      },
    ]
  })
}

/** Os projetos cuja última publicação não foi ao ar. */
export function publishNotices(
  projects: Project[],
  repos: Repo[],
  clock: { now: Date; today: string; timeZone: string },
): Notice[] {
  return projects.flatMap((project) => {
    const repo = repos.find((one) => one.project_id === project.id)
    if (!repo || !failureOf(repo)) return []
    return [
      {
        key: `publish:${repo.id}`,
        text: `${project.name} não publicou`,
        detail: sayCode(repo, clock).note,
        day: clock.today,
        action: { label: 'Ver', to: `/projetos/${project.id}?ver=codigo` },
      },
    ]
  })
}

/** Tarefas em andamento que ninguém mexe há uma semana ou mais. A que tem prazo adiante espera. */
export function stalledNotice(open: Task[], today: string, timeZone: string): Notice[] {
  const idle = (task: Task) => daysBetween(localDateKey(new Date(task.updated_at), timeZone), today)
  const stalled = open
    .filter((task) => (task.status === 'doing' || task.status === 'review') && !task.due_at)
    .filter((task) => idle(task) >= STALLED_DAYS)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
  const [oldest] = stalled
  if (!oldest) return []
  return [
    {
      key: 'stalled',
      text:
        stalled.length === 1
          ? `${oldest.title}: parada há ${idle(oldest)} dias`
          : `${stalled.length} tarefas em andamento estão paradas`,
      detail:
        stalled.length === 1
          ? 'Está em andamento e sem prazo'
          : `A mais antiga há ${idle(oldest)} dias: ${oldest.title}`,
      day: today,
      action: { label: 'Ver', to: `/tarefas?tarefa=${oldest.id}` },
    },
  ]
}

/** Os três mais urgentes. No mesmo dia, vale a ordem em que os módulos chegam. */
export function topNotices(lists: Notice[][], today: string): Notice[] {
  const when = ({ day }: Notice) => (day < today ? today : day)
  return lists
    .flat()
    .sort((a, b) => when(a).localeCompare(when(b)))
    .slice(0, SHOWN)
}
