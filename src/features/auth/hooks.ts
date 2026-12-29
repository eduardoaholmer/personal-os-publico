import { use } from 'react'

import { type AuthState, AuthContext } from './context'

export function useAuth(): AuthState {
  const state = use(AuthContext)
  if (!state) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return state
}
