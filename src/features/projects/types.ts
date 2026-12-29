import { type Tables } from '@/lib/database.types'

export type Project = Tables<'projects'>
export type Milestone = Tables<'milestones'>
export type ProjectStatus = 'planning' | 'active' | 'paused' | 'done'
/** `at` é o dia em que foi guardado; os antigos não têm. */
export type ProjectLink = { label: string; url: string; at?: string }

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planejando',
  active: 'Em andamento',
  paused: 'Pausado',
  done: 'Concluído',
}

export function linksOf(project: Pick<Project, 'links'>): ProjectLink[] {
  if (!Array.isArray(project.links)) return []
  return project.links.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const { label, url, at } = item as Record<string, unknown>
    // Só endereço da web vira link na tela.
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return []
    return [
      {
        label: typeof label === 'string' && label ? label : url,
        url,
        ...(typeof at === 'string' ? { at } : {}),
      },
    ]
  })
}
