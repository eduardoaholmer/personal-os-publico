import { AuthApiError, type Session } from '@supabase/supabase-js'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderApp } from '@/test/render-app'

type Listener = (event: string, session: Session | null) => void

const auth = vi.hoisted(() => ({
  listener: undefined as Listener | undefined,
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => ({ auth }),
}))

const session = { user: { id: 'u1', email: 'ana@exemplo.test' } } as unknown as Session

function emit(next: Session | null) {
  act(() => auth.listener?.(next ? 'SIGNED_IN' : 'SIGNED_OUT', next))
}

function renderAt(path: string) {
  return renderApp(path).router
}

const GREETING = /^(Bom dia|Boa tarde|Boa noite)$/

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  auth.listener = undefined
  auth.onAuthStateChange.mockImplementation((callback: Listener) => {
    auth.listener = callback
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  auth.signInWithOtp.mockResolvedValue({ data: {}, error: null })
  auth.verifyOtp.mockResolvedValue({ data: {}, error: null })
  auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: null })
  auth.signOut.mockResolvedValue({ error: null })
})

describe('rotas protegidas', () => {
  it('espera a sessão salva antes de decidir', () => {
    renderAt('/')
    expect(screen.getByRole('status')).toHaveTextContent('Carregando sua sessão…')
  })

  it('sem sessão, leva para a tela de entrada', () => {
    const router = renderAt('/')
    emit(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/entrar')
  })

  it('sem sessão, a política de privacidade abre a partir da tela de entrada', async () => {
    const user = userEvent.setup()
    const router = renderAt('/entrar')
    emit(null)
    await user.click(screen.getByRole('link', { name: 'Política de privacidade' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/privacidade')
  })

  it('com sessão, abre o dashboard', () => {
    renderAt('/')
    emit(session)
    expect(screen.getByRole('heading', { level: 1, name: GREETING })).toBeInTheDocument()
  })

  it('quem já entrou e abre /entrar volta para o início', () => {
    const router = renderAt('/entrar')
    emit(session)
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('entrar com link mágico', () => {
  it('não envia com e-mail inválido', async () => {
    const user = userEvent.setup()
    renderAt('/entrar')
    emit(null)
    await user.type(screen.getByLabelText('E-mail'), 'ana@')
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))
    expect(screen.getByText(/Digite um e-mail válido/)).toBeInTheDocument()
    expect(auth.signInWithOtp).not.toHaveBeenCalled()
  })

  it('envia o link com retorno para /auth/callback e mostra o passo do código', async () => {
    const user = userEvent.setup()
    renderAt('/entrar')
    emit(null)
    await user.type(screen.getByLabelText('E-mail'), '  ana@exemplo.test ')
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))

    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'ana@exemplo.test',
      options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reenviar em/ })).toBeDisabled()
  })

  it.each([
    ['over_email_send_rate_limit', 'Limite de e-mails atingido por agora'],
    ['over_request_rate_limit', 'Muitos pedidos seguidos. Espere um minuto'],
  ])('explica quando há pedidos demais (%s)', async (code, message) => {
    auth.signInWithOtp.mockResolvedValue({
      data: {},
      error: new AuthApiError('rate limit', 429, code),
    })
    const user = userEvent.setup()
    renderAt('/entrar')
    emit(null)
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.test')
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))
    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })

  it('guarda a página pedida para voltar a ela depois do link', async () => {
    const user = userEvent.setup()
    renderAt('/?aba=hoje')
    emit(null)
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.test')
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))
    expect(localStorage.getItem('personal-os:auth-next')).toBe('/?aba=hoje')
  })
})

describe('entrar com o código de 6 dígitos', () => {
  async function reachCodeStep() {
    const user = userEvent.setup()
    const router = renderAt('/entrar')
    emit(null)
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.test')
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))
    return { user, router }
  }

  it('aceita só números e confere o código no Supabase', async () => {
    const { user, router } = await reachCodeStep()
    const field = screen.getByLabelText('Ou digite o código de 6 dígitos')
    await user.type(field, '12a3 456')
    expect(field).toHaveValue('123456')
    await user.click(screen.getByRole('button', { name: 'Entrar com o código' }))
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'ana@exemplo.test', token: '123456', type: 'email' })

    emit(session)
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: GREETING })).toBeInTheDocument()
  })

  it('avisa quando o código expirou', async () => {
    auth.verifyOtp.mockResolvedValue({ data: {}, error: new AuthApiError('expired', 403, 'otp_expired') })
    const { user } = await reachCodeStep()
    await user.type(screen.getByLabelText('Ou digite o código de 6 dígitos'), '123456')
    await user.click(screen.getByRole('button', { name: 'Entrar com o código' }))
    expect(screen.getByRole('alert')).toHaveTextContent('expirou ou já foi usado')
  })

  it('mantém o passo do código depois de recarregar', async () => {
    await reachCodeStep()
    expect(sessionStorage.getItem('personal-os:auth-pending-email')).toBe('ana@exemplo.test')
  })

  it('volta para o e-mail com "Usar outro e-mail"', async () => {
    const { user } = await reachCodeStep()
    await user.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(sessionStorage.getItem('personal-os:auth-pending-email')).toBeNull()
  })
})

describe('retorno do link (/auth/callback)', () => {
  it('troca o código por uma sessão e segue para a página guardada', async () => {
    localStorage.setItem('personal-os:auth-next', '/design')
    const router = renderAt('/auth/callback?code=abc')
    emit(null)
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc')
    emit(session)
    // /design carrega sob demanda: a navegação termina depois do import.
    await waitFor(() => expect(router.state.location.pathname).toBe('/design'))
  })

  it('explica o erro quando o link foi aberto em outro navegador', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: {},
      error: new AuthApiError('invalid flow state', 404, 'flow_state_not_found'),
    })
    const user = userEvent.setup()
    const router = renderAt('/auth/callback?code=outro')
    emit(null)
    expect(await screen.findByRole('alert')).toHaveTextContent('mesmo aparelho e navegador')
    await user.click(screen.getByRole('button', { name: 'Pedir outro link' }))
    expect(router.state.location.pathname).toBe('/entrar')
  })

  it('mostra link expirado sem tentar trocar o código', () => {
    renderAt('/auth/callback#error=access_denied&error_code=otp_expired')
    emit(null)
    expect(screen.getByRole('alert')).toHaveTextContent('expirou ou já foi usado')
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('depois de entrar pelo link, sair não mostra o pedido antigo', () => {
    sessionStorage.setItem('personal-os:auth-pending-email', 'ana@exemplo.test')
    const router = renderAt('/auth/callback?code=abc')
    emit(null)
    emit(session)
    expect(router.state.location.pathname).toBe('/')
    emit(null)
    expect(router.state.location.pathname).toBe('/entrar')
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
  })

  it('não aceita redirecionar para fora do app', () => {
    localStorage.setItem('personal-os:auth-next', '//site-estranho.test')
    const router = renderAt('/auth/callback?code=abc')
    emit(session)
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('sair', () => {
  it('sai só deste aparelho e volta para a tela de entrada', async () => {
    const user = userEvent.setup()
    const router = renderAt('/')
    emit(session)
    await user.click(screen.getByRole('button', { name: 'Conta e preferências' }))
    await user.click(screen.getByRole('button', { name: 'Sair' }))
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    emit(null)
    expect(router.state.location.pathname).toBe('/entrar')
  })
})
