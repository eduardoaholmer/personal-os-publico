import { useRouteError } from 'react-router'

import { ErrorState } from '@/components/ui'

import { MessageScreen } from './MessageScreen'

export function RouteErrorPage() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)

  return (
    <MessageScreen title="Erro">
      <ErrorState
        title="Algo deu errado nesta tela"
        description="Recarregar costuma resolver. Seus dados continuam salvos."
        retryLabel="Recarregar"
        onRetry={() => window.location.reload()}
      />
    </MessageScreen>
  )
}
