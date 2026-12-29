import { QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { type ReactNode, useEffect, useState } from 'react'
import { RouterProvider } from 'react-router/dom'

import { AuthProvider, useAuth } from '@/features/auth'
import { createPersister, createQueryClient, OFFLINE_CACHE_MAX_AGE, persistRules } from '@/lib/query'

import { router } from './router'

const OWNER_KEY = 'personal-os-cache-owner'

/**
 * O cache das telas fica guardado no aparelho para abrir sem internet. Se outra conta entrar
 * (ou a pessoa sair), ele é descartado antes de qualquer tela usá-lo.
 */
function SessionCacheGuard() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const userId = auth.status === 'signed-in' ? auth.session.user.id : null
  useEffect(() => {
    if (auth.status === 'loading' || auth.status === 'unconfigured') return
    const owner = localStorage.getItem(OWNER_KEY)
    if (userId !== owner) {
      if (owner !== null) queryClient.clear()
      if (userId) localStorage.setItem(OWNER_KEY, userId)
      else localStorage.removeItem(OWNER_KEY)
    }
  }, [auth.status, userId, queryClient])
  return null
}

function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  const [persister] = useState(createPersister)
  if (!persister) return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: OFFLINE_CACHE_MAX_AGE,
        dehydrateOptions: persistRules,
      }}
      // A cópia guardada aparece na hora, mas pode ser de um segundo antes da última mudança:
      // ao abrir, cada tela confere com o servidor. Sem internet, a cópia vale até a conexão voltar.
      onSuccess={() => {
        void queryClient.invalidateQueries({ refetchType: 'none' })
      }}
    >
      {children}
    </PersistQueryClientProvider>
  )
}

export function App() {
  return (
    <Providers>
      <AuthProvider>
        <SessionCacheGuard />
        <RouterProvider router={router} />
      </AuthProvider>
    </Providers>
  )
}
