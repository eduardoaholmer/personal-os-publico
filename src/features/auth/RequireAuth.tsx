import { Navigate, Outlet, useLocation } from 'react-router'

import { FullScreenStatus } from './components/FullScreenStatus'
import { SetupNotice } from './components/SetupNotice'
import { useAuth } from './hooks'

/** Rotas filhas só abrem com sessão; sem ela, vai para /entrar e volta depois. */
export function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'unconfigured') return <SetupNotice />
  if (auth.status === 'loading') return <FullScreenStatus label="Carregando sua sessão…" />
  if (auth.status === 'signed-out') {
    const from = location.pathname + location.search + location.hash
    return <Navigate to="/entrar" replace state={{ from }} />
  }
  return <Outlet />
}
