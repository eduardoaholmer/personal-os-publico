import { type Task } from '@/features/tasks'

import { type Clock, isClosed, viewProject } from './overview'
import { type Milestone, type Project, PROJECT_STATUS_LABELS, type ProjectStatus } from './types'
import { count, countdown } from './words'

/** Um projeto numa linha, para outras telas: "9 dias até Site no ar", "4 tarefas abertas". */
export function projectLine(project: Project, milestones: Milestone[], tasks: Task[], clock: Clock): string {
  if (project.archived_at) return 'Arquivado'
  if (isClosed(project)) return PROJECT_STATUS_LABELS[project.status as ProjectStatus]
  const { nextMilestone, open } = viewProject(project, milestones, tasks, clock)
  if (nextMilestone?.due_on) {
    const { led, words, name } = countdown(nextMilestone.name, nextMilestone.due_on, clock.today)
    return led === '0'
      ? `Hoje: ${name}`
      : words.endsWith('até')
        ? `${led} ${words} ${name}`
        : `${led} ${words}`
  }
  return open.length ? count(open.length, 'tarefa aberta', 'tarefas abertas') : 'Nenhuma tarefa aberta'
}
