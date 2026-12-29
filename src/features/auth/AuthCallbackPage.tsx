import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'

import { ErrorState } from '@/components/ui'

import { authErrorMessage, exchangeCode, peekNext } from './api'
import { AuthLayout } from './components/AuthLayout'
import { FullScreenStatus } from './components/FullScreenStatus'
import { SetupNotice } from './components/SetupNotice'
import { useAuth } from './hooks'

/** Lê o retorno do link mágico: o Supabase manda `?code=` ou, se o link falhou, `error_code` (na query ou no hash). */
function readCallback(search: string, hash: string) {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const errorCode =
    query.get('error_code') ?? fragment.get('error_code') ?? query.get('error') ?? fragment.get('error')
  return { code: query.get('code'), errorCode }
}

/** Destino do link do e-mail: troca o código por uma sessão e segue para a página pedida. */
export function AuthCallbackPage() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { code, errorCode } = readCallback(location.search, location.hash)
  const [failure, setFailure] = useState<string | null>(() => {
    if (errorCode) return authErrorMessage(errorCode)
    if (!code) return 'O link está incompleto. Peça um novo na tela de entrada.'
    return null
  })

  useEffect(() => {
    if (!code || errorCode || auth.status !== 'signed-out') return
    let active = true
    exchangeCode(code).catch((error: unknown) => {
      if (active) setFailure(authErrorMessage(error))
    })
    return () => {
      active = false
    }
  }, [code, errorCode, auth.status])

  if (auth.status === 'unconfigured') return <SetupNotice />
  // Já tem sessão (o link deu certo agora ou foi aberto de novo): segue em frente.
  if (auth.status === 'signed-in') return <Navigate to={peekNext()} replace />
  if (!failure) return <FullScreenStatus label="Entrando…" />

  return (
    <AuthLayout>
      <h1 className="sr-only">Não deu para entrar</h1>
      <ErrorState
        title="Não deu para entrar com esse link"
        description={failure}
        onRetry={() => navigate('/entrar', { replace: true })}
        retryLabel="Pedir outro link"
      />
    </AuthLayout>
  )
}
