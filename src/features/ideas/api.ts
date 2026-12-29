import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Idea } from './types'

export const ideasKey = ['ideas'] as const

export async function fetchIdeas(): Promise<Idea[]> {
  const { data, error } = await getSupabase()
    .from('ideas')
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id')
  if (error) throw error
  const rows = await overlay('ideas', data as Idea[], (payload) => newIdeaRow(payload as NewIdea))
  return rows.filter((idea) => !idea.deleted_at).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export type NewIdea = Pick<Idea, 'id' | 'workspace_id' | 'title'>
export type IdeaPatch = Partial<
  Pick<
    Idea,
    | 'workspace_id'
    | 'title'
    | 'notes'
    | 'for_whom'
    | 'to_find_out'
    | 'first_step'
    | 'looked_at'
    | 'project_id'
    | 'task_id'
    | 'became_at'
    | 'deleted_at'
  >
>

/** O registro completo como o banco o criaria. Serve à tela otimista. */
export function newIdeaRow(idea: NewIdea): Idea {
  const now = new Date().toISOString()
  return {
    user_id: '',
    notes: '',
    for_whom: '',
    to_find_out: '',
    first_step: '',
    stage: 'captured',
    looked_at: now,
    project_id: null,
    task_id: null,
    became_at: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...idea,
  }
}

export const insertIdea = (idea: NewIdea) => queueInsert('ideas', idea)
export const patchIdea = (id: string, patch: IdeaPatch) => queueUpdate('ideas', id, patch)
