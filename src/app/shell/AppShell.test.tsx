import { type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderApp } from '@/test/render-app'

const auth = vi.hoisted(() => ({
  listener: undefined as ((event: string, session: unknown) => void) | undefined,
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => ({ auth }),
}))

const session = { user: { id: 'u1', email: 'ana@exemplo.test' } } as unknown as Session

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => auth.listener?.('SIGNED_IN', session))
  return view
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
    auth.listener = callback
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  auth.signOut.mockResolvedValue({ error: null })
})

describe('shell', () => {
  it('mostra só os módulos que existem na navegação', () => {
    signedInAt('/')
    const sidebar = screen.getByRole('complementary', { name: 'Navegação principal' })
    const links = within(within(sidebar).getByRole('navigation', { name: 'Seções' }))
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(links).toEqual([
      'Dashboard',
      'Tarefas',
      'Calendário',
      'Projetos',
      'Anotações',
      'Ideias',
      'Biblioteca',
      'Revisão',
      'Hábitos',
      'Treinos',
      'Alimentação',
      'Finanças',
      'Estudos',
    ])
  })

  it('marca o item ativo com aria-current na sidebar e na barra do celular', () => {
    signedInAt('/tarefas')
    const sidebar = screen.getByRole('complementary', { name: 'Navegação principal' })
    expect(within(sidebar).getByRole('link', { name: 'Tarefas' })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')

    const tabs = screen.getByRole('navigation', { name: 'Navegação' })
    expect(within(tabs).getByRole('link', { name: 'Tarefas' })).toHaveAttribute('aria-current', 'page')
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Início', 'Agenda', 'Tarefas', 'Mais'])
  })

  it('Projetos fica em Mais no celular', () => {
    signedInAt('/mais')
    const more = screen.getByRole('navigation', { name: 'Outras seções' })
    expect(within(more).getByRole('link', { name: 'Projetos' })).toHaveAttribute('href', '/projetos')
  })

  it('tem atalho para pular direto ao conteúdo', () => {
    signedInAt('/')
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute('href', '#conteudo')
    expect(document.getElementById('conteudo')?.tagName).toBe('MAIN')
  })

  it('abre a gaveta no tablet e fecha ao navegar', async () => {
    const user = userEvent.setup()
    const { router } = signedInAt('/')
    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    const drawer = screen.getByRole('dialog', { name: 'Menu' })
    expect(drawer).toHaveAttribute('open')
    await user.click(within(drawer).getByRole('link', { name: 'Projetos' }))
    expect(router.state.location.pathname).toBe('/projetos')
    expect(drawer).not.toHaveAttribute('open')
  })

  it('menu da conta mostra o e-mail, leva às preferências e fecha com Esc', async () => {
    const user = userEvent.setup()
    signedInAt('/')
    const button = screen.getByRole('button', { name: 'Conta e preferências' })
    expect(button).toHaveTextContent('A')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ana@exemplo.test')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Preferências' })).toHaveAttribute('href', '/preferencias')
    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('indicador de sincronização mostra quando fica offline', () => {
    signedInAt('/')
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Tudo sincronizado')
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Offline · 0 pendentes')
    onLine.mockRestore()
  })

  it('"Mais" tem tudo que não está na barra de baixo, na ordem do menu, e Sair', async () => {
    const user = userEvent.setup()
    signedInAt('/mais')
    const sections = screen.getByRole('navigation', { name: 'Outras seções' })
    expect(
      within(sections)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Projetos',
      'Anotações',
      'Ideias',
      'Biblioteca',
      'Revisão',
      'Hábitos',
      'Treinos',
      'Alimentação',
      'Finanças',
      'Estudos',
      'Espaços',
      'Lixeira',
      'Preferências',
    ])
    await user.click(
      within(screen.getByRole('region', { name: 'Conta' })).getByRole('button', { name: 'Sair' }),
    )
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
