import { type ReactNode, useEffect, useState } from 'react'

import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'
import { setSyncUser } from '@/lib/sync/outbox'

import { writePendingEmail } from './api'
import { type AuthState, AuthContext } from './context'

/** Mantém a sessão do Supabase Auth em contexto. A sessão fica salva no aparelho e se renova sozinha. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() =>
    isSupabaseConfigured ? { status: 'loading' } : { status: 'unconfigured' },
  )

  useEffect(() => {
    if (!isSupabaseConfigured) return
    // O primeiro evento (INITIAL_SESSION) traz a sessão salva; os seguintes, entrada, saída e renovação.
    // Nada de chamar o Supabase dentro deste callback: ele roda com o lock de autenticação.
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
      // Pedido de link concluído, por qualquer caminho: não mostrar o passo do código depois de sair.
      if (session) writePendingEmail(null)
      // A fila do aparelho só envia o que é de quem está conectado.
      setSyncUser(session?.user.id ?? null)
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out' })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}
