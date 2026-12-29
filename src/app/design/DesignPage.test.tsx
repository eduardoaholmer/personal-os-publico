import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { DesignPage } from './DesignPage'

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/design', element: <DesignPage /> },
      { path: '/', element: null },
    ],
    {
      initialEntries: [path],
    },
  )
  return render(<RouterProvider router={router} />)
}

describe('/design', () => {
  it('mostra as seções do artboard Fundação visual', () => {
    renderAt('/design')
    expect(screen.getByRole('heading', { level: 1, name: 'Fundação visual' })).toBeInTheDocument()
    for (const name of [
      'Cores',
      'Tipografia',
      'Raios',
      'Espaçamento',
      'Vidro e luz',
      'Componentes',
      'Estados de dados',
      'Movimento',
      'Acessibilidade',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('marca o item de navegação ativo com aria-current', () => {
    renderAt('/design')
    expect(screen.getByRole('link', { name: 'Item ativo' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Item padrão' })).not.toHaveAttribute('aria-current')
  })

  it('as simulações ligam os atributos no <html> e desligam ao sair', async () => {
    const user = userEvent.setup()
    const { unmount } = renderAt('/design')
    await user.click(screen.getByRole('switch', { name: 'Simular transparência reduzida' }))
    await user.click(screen.getByRole('switch', { name: 'Simular movimento reduzido' }))
    expect(document.documentElement.dataset.transparency).toBe('reduced')
    expect(document.documentElement.dataset.motion).toBe('reduced')

    unmount()
    expect(document.documentElement.dataset.transparency).toBeUndefined()
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })
})
