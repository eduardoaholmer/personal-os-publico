import { type Session } from '@supabase/supabase-js'

import { toast } from '@/components/ui'
import { DEFAULT_TIME_ZONE } from '@/lib/dates'
import { createFakeDb, fakeClient } from '@/test/fake-supabase'

import { withDefaults } from './defaults'
import { DEMO_USER, seed } from './seed'
import { serve } from './server'

/**
 * Entra no lugar de `src/lib/supabase.ts` quando o app é montado com `--mode demo` (veja
 * `vite.config.ts`). Tudo vive na memória da aba: recarregar a página volta ao começo.
 */
export const isSupabaseConfigured = true

const db = createFakeDb()
seed(db, new Date(), DEFAULT_TIME_ZONE)
serve(db)

const session = {
  access_token: 'demonstracao',
  refresh_token: 'demonstracao',
  token_type: 'bearer',
  expires_in: 3600,
  user: {
    id: DEMO_USER,
    email: 'ana@example.com',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  },
} satisfies Session

const refused = { data: null, error: new Error('Sem contas na demonstração.') }
const auth = {
  onAuthStateChange: (listener: (event: string, session: Session) => void) => {
    const timer = setTimeout(() => listener('INITIAL_SESSION', session))
    return { data: { subscription: { unsubscribe: () => clearTimeout(timer) } } }
  },
  getSession: async () => ({ data: { session }, error: null }),
  getUser: async () => ({ data: { user: session.user }, error: null }),
  signOut: async () => {
    toast({ message: 'Aqui não há conta para sair', detail: 'Recarregue a página para recomeçar' })
    return { error: null }
  },
  signInWithOtp: async () => refused,
  verifyOtp: async () => refused,
  exchangeCodeForSession: async () => refused,
  oauth: {
    getAuthorizationDetails: async () => refused,
    approveAuthorization: async () => refused,
    denyAuthorization: async () => refused,
    listGrants: async () => ({ data: [], error: null }),
    revokeGrant: async () => refused,
  },
}

const client = withDefaults(fakeClient(db, auth), db)

export const getSupabase = () => client
