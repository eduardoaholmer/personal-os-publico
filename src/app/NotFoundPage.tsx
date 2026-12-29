import { useNavigate } from 'react-router'

import { Button, EmptyState, IconSearch } from '@/components/ui'

import { MessageScreen } from './MessageScreen'

export function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <MessageScreen title="Página não encontrada">
      <EmptyState
        tone="neutral"
        icon={<IconSearch size={24} />}
        title="Essa página não existe"
        description="O endereço pode ter mudado ou estar com um erro de digitação."
        actions={<Button onClick={() => navigate('/')}>Ir para o início</Button>}
      />
    </MessageScreen>
  )
}
