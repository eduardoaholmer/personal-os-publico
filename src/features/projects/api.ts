import { type Json } from '@/lib/database.types'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Milestone, type Project, type ProjectLink } from './types'

export const projectsKey = ['projects'] as const
export const milestonesKey = ['milestones'] as const

/** Projetos ativos e arquivados (a lixeira fica de fora). */
export async function fetchProjects(): Promise<Project[]> {
  const { data, error } = await getSupabase()
    .from('projects')
    .select('*')
    .is('deleted_at', null)
    .order('position')
  if (error) throw error
  return overlay('projects', data ?? [], (payload) => ({
    description: '',
    status: 'active',
    stack: [],
    wip_limit: null,
    links: [],
    position: 0,
    ...payload,
  }))
}

export async function fetchMilestones(): Promise<Milestone[]> {
  const { data, error } = await getSupabase()
    .from('milestones')
    .select('*')
    .is('deleted_at', null)
    .order('position')
  if (error) throw error
  return overlay('milestones', data ?? [], (payload) => ({
    due_on: null,
    completed_at: null,
    position: 0,
    ...payload,
  }))
}

export type NewProject = Pick<Project, 'id' | 'workspace_id' | 'name'> &
  Partial<Pick<Project, 'description' | 'status' | 'stack' | 'wip_limit' | 'position'>> & {
    links?: ProjectLink[]
  }

export async function insertProject({ links, ...project }: NewProject): Promise<Project> {
  const row = { ...project, ...(links ? { links: links as unknown as NonNullable<Json> } : {}) }
  return (await queueInsert('projects', row)) as Project
}

export type ProjectPatch = Partial<
  Pick<
    Project,
    | 'name'
    | 'description'
    | 'status'
    | 'stack'
    | 'wip_limit'
    | 'workspace_id'
    | 'position'
    | 'archived_at'
    | 'deleted_at'
  >
> & { links?: ProjectLink[] }

export async function patchProject(id: string, { links, ...patch }: ProjectPatch): Promise<Project> {
  const row = { ...patch, ...(links ? { links: links as unknown as NonNullable<Json> } : {}) }
  return (await queueUpdate('projects', id, row)) as Project
}

export type NewMilestone = Pick<Milestone, 'id' | 'project_id' | 'name'> &
  Partial<Pick<Milestone, 'due_on' | 'position'>>

export async function insertMilestone(milestone: NewMilestone): Promise<Milestone> {
  return (await queueInsert('milestones', milestone)) as Milestone
}

export type MilestonePatch = Partial<
  Pick<Milestone, 'name' | 'due_on' | 'completed_at' | 'position' | 'deleted_at'>
>

export async function patchMilestone(id: string, patch: MilestonePatch): Promise<Milestone> {
  return (await queueUpdate('milestones', id, patch)) as Milestone
}
