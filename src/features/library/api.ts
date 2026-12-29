import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type SavedLink } from './types'

export const libraryKey = ['saved_links'] as const

export async function fetchSavedLinks(): Promise<SavedLink[]> {
  const { data, error } = await getSupabase()
    .from('saved_links')
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id')
  if (error) throw error
  const rows = await overlay('saved_links', data as SavedLink[], (payload) =>
    newLinkRow(payload as NewSavedLink),
  )
  return rows.filter((link) => !link.deleted_at)
}

export type NewSavedLink = Pick<SavedLink, 'id' | 'workspace_id' | 'url' | 'title' | 'kind'> &
  Partial<Pick<SavedLink, 'notes' | 'medium' | 'position'>>
export type SavedLinkPatch = Partial<
  Pick<
    SavedLink,
    | 'workspace_id'
    | 'url'
    | 'title'
    | 'notes'
    | 'kind'
    | 'medium'
    | 'takeaway'
    | 'read_at'
    | 'position'
    | 'deleted_at'
  >
>

/** O registro completo como o banco o criaria. Serve à tela otimista. */
export function newLinkRow(link: NewSavedLink): SavedLink {
  const now = new Date().toISOString()
  return {
    user_id: '',
    notes: '',
    medium: null,
    takeaway: '',
    read_at: null,
    position: 0,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...link,
  }
}

export const insertSavedLink = (link: NewSavedLink) => queueInsert('saved_links', link)
export const patchSavedLink = (id: string, patch: SavedLinkPatch) => queueUpdate('saved_links', id, patch)
