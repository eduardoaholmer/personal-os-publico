import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type Workspace } from './types'

export const workspacesKey = ['workspaces'] as const

/**
 * Espaços da conta (ativos e arquivados), em ordem. Na primeira vez, a função do banco
 * cria os quatro padrões; depois disso nunca mais recria.
 */
export async function fetchWorkspaces(): Promise<Workspace[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('workspaces')
    .select('*')
    .is('deleted_at', null)
    .order('position', { ascending: true })
  if (error) throw error
  if (data.length > 0) return overlay('workspaces', data)
  const seeded = await supabase.rpc('seed_default_workspaces')
  if (seeded.error) throw seeded.error
  return seeded.data
}

export type NewWorkspace = Pick<Workspace, 'id' | 'name' | 'color' | 'icon' | 'position'>

export async function insertWorkspace(workspace: NewWorkspace): Promise<Workspace> {
  return (await queueInsert('workspaces', workspace)) as Workspace
}

export type WorkspacePatch = Partial<Pick<Workspace, 'name' | 'color' | 'icon' | 'position' | 'archived_at'>>

export async function patchWorkspace(id: string, patch: WorkspacePatch): Promise<Workspace> {
  return (await queueUpdate('workspaces', id, patch)) as Workspace
}

/** Exclusão lógica: a linha vai para a lixeira (deleted_at). */
export async function trashWorkspace(id: string): Promise<void> {
  await queueUpdate('workspaces', id, { deleted_at: new Date().toISOString() })
}
