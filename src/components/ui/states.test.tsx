import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { Skeleton } from './Skeleton'
import { StatusPill } from './StatusPill'

describe('EmptyState', () => {
  it('explica o vazio e oferece a ação', () => {
    render(
      <EmptyState
        title="Nada pendente pra hoje"
        description="Puxe algo da semana."
        actions={<button type="button">Adicionar tarefa</button>}
      />,
    )
    expect(screen.getByText('Nada pendente pra hoje')).toBeInTheDocument()
    expect(screen.getByText('Puxe algo da semana.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adicionar tarefa' })).toBeInTheDocument()
  })
})

describe('ErrorState', () => {
  it('é anunciado como alerta e "Tentar de novo" chama onRetry', async () => {
    const onRetry = vi.fn()
    render(<ErrorState title="Não deu pra carregar suas tarefas" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Não deu pra carregar suas tarefas')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('sem onRetry não mostra botão', () => {
    render(<ErrorState title="Falhou" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('StatusPill', () => {
  it('mostra símbolo e texto; o símbolo é decorativo', () => {
    render(
      <StatusPill tone="danger" symbol="!">
        Atrasada
      </StatusPill>,
    )
    const pill = screen.getByText('Atrasada')
    const symbol = screen.getByText('!')
    expect(pill).toContainElement(symbol)
    expect(symbol).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Skeleton', () => {
  it('fica fora da árvore de acessibilidade', () => {
    const { container } = render(<Skeleton className="h-4 w-20" />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })
})
