import { type Session } from '@supabase/supabase-js'
import { createContext } from 'react'

export type AuthState =
  /** Falta o `.env.local`. */
  | { status: 'unconfigured' }
  /** Lendo a sessão salva neste aparelho. */
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: Session }

export const AuthContext = createContext<AuthState | null>(null)
