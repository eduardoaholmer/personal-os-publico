import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { type Database } from './database.types'

export type AppSupabaseClient = SupabaseClient<Database>

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Falso quando falta o `.env.local`: o app explica como configurar em vez de quebrar. */
export const isSupabaseConfigured = Boolean(url && anonKey)

let client: AppSupabaseClient | undefined

export function getSupabase(): AppSupabaseClient {
  if (!url || !anonKey) {
    throw new Error(
      'Supabase não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.local',
    )
  }
  client ??= createClient<Database>(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      // O código do link mágico é trocado em /auth/callback, onde dá para mostrar um erro claro.
      detectSessionInUrl: false,
      storageKey: 'personal-os-auth',
    },
  })
  return client
}
