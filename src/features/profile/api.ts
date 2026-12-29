import { type Json } from '@/lib/database.types'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueRpc, queueUpdate } from '@/lib/sync/outbox'

import { type Profile, type ProfilePreferences } from './types'

export const profileKey = ['profile'] as const

export async function fetchProfile(): Promise<Profile> {
  const { data, error } = await getSupabase().from('profiles').select('*').single()
  if (error) throw error
  const [profile] = await overlay('profiles', [data])
  return profile ?? data
}

export type ProfilePatch = Partial<Pick<Profile, 'display_name' | 'timezone' | 'week_start'>> & {
  preferences?: ProfilePreferences
}

/**
 * Atualiza o perfil. `preferences` é mesclado no servidor (merge_profile_preferences),
 * para não apagar chaves gravadas por outro aparelho. Sem conexão, as duas partes entram
 * na fila e a resposta é a versão local (ou null, se só preferências mudaram).
 */
export async function patchProfile(id: string, patch: ProfilePatch): Promise<Profile | null> {
  const { preferences, ...fields } = patch
  let profile: unknown = null
  if (Object.keys(fields).length > 0) profile = await queueUpdate('profiles', id, fields, 'Perfil')
  if (preferences) {
    const merged = await queueRpc('merge_profile_preferences', { patch: preferences as Json }, 'Preferências')
    profile = merged ?? profile
  }
  return profile as Profile | null
}
