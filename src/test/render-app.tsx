import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { routes } from '@/app/router'
import { AuthProvider } from '@/features/auth'

/** Renderiza o app inteiro numa rota, com cache novo e sem novas tentativas. */
export function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      // Como no app: sem rede, a busca espera a conexão em vez de virar erro.
      queries: { retry: false, networkMode: 'online' },
      mutations: { networkMode: 'always' },
    },
  })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { router, queryClient, ...view }
}
