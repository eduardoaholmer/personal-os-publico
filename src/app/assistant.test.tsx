import { AuthApiError, AuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from '@/components/ui'
import { createFakeDb, type FakeDb, fakeClient } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback'

const h = vi.hoisted(() => {
  const oauth = {
    getAuthorizationDetails: vi.fn(),
    approveAuthorization: vi.fn(),
    denyAuthorization: vi.fn(),
    listGrants: vi.fn(),
    revokeGrant: vi.fn(),
  }
  const state = {
    db: undefined as unknown as FakeDb,
    listener: undefined as ((event: string, session: unknown) => void) | undefined,
    oauth,
    auth: {
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        state.listener = callback
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: async () => ({ error: null }),
      oauth,
    },
  }
  return state
})

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabase: () => fakeClient(h.db, h.auth),
}))
const nav = vi.hoisted(() => ({ goTo: vi.fn() }))
vi.mock('@/lib/browser', () => nav)

const session = { user: { id: 'u1', email: 'ana@exemplo.test' } } as unknown as Session

function signedInAt(path: string) {
  const view = renderApp(path)
  act(() => h.listener?.('SIGNED_IN', session))
  return view
}
const ok = (data: unknown) => Promise.resolve({ data, error: null })
const fails = (error: Error) => Promise.resolve({ data: null, error })
const asks = (redirect_uri: string) =>
  ok({
    authorization_id: 'pedido',
    redirect_uri,
    client: { id: 'c1', name: 'Claude' },
    user: { id: 'u1', email: 'ana@exemplo.test' },
    scope: 'openid',
  })
const REQUEST = '/autorizar?authorization_id=pedido'

beforeEach(() => {
  localStorage.clear()
  nav.goTo.mockReset()
  for (const call of Object.values(h.oauth)) call.mockReset()
  useToastStore.setState({ toasts: [] })
  h.db = createFakeDb()
  h.db.tables.profiles = [{ id: 'u1', timezone: 'America/Sao_Paulo', week_start: 1, preferences: {} }]
})

describe('Autorizar o Claude', () => {
  it('mostra a conta e o que ele alcança, e volta ao Claude depois de conectar', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => asks(CLAUDE))
    h.oauth.approveAuthorization.mockImplementation(() => ok({ redirect_url: `${CLAUDE}?code=abc` }))
    signedInAt(REQUEST)

    expect(await screen.findByRole('heading', { name: 'Conectar o Claude?' })).toBeInTheDocument()
    expect(screen.getByText('ana@exemplo.test')).toBeInTheDocument()
    expect(screen.getByText('Ver Finanças ou os arquivos dos projetos')).toBeInTheDocument()
    expect(h.oauth.approveAuthorization).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Conectar' }))
    expect(h.oauth.approveAuthorization).toHaveBeenCalledWith('pedido', { skipBrowserRedirect: true })
    await vi.waitFor(() => expect(nav.goTo).toHaveBeenCalledWith(`${CLAUDE}?code=abc`))
    expect(await screen.findByRole('heading', { name: 'Voltando ao Claude…' })).toBeInTheDocument()
  })

  it('"Agora não" recusa o pedido', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => asks(CLAUDE))
    h.oauth.denyAuthorization.mockImplementation(() => ok({ redirect_url: `${CLAUDE}?error=access_denied` }))
    signedInAt(REQUEST)
    await userEvent.click(await screen.findByRole('button', { name: 'Agora não' }))
    await vi.waitFor(() => expect(nav.goTo).toHaveBeenCalledWith(`${CLAUDE}?error=access_denied`))
    expect(h.oauth.approveAuthorization).not.toHaveBeenCalled()
  })

  it('não oferece conectar quem não é o Claude, mesmo usando o nome dele', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => asks('https://golpe.test/volta'))
    signedInAt(REQUEST)
    expect(
      await screen.findByRole('heading', { name: '! Este pedido não veio do Claude' }),
    ).toBeInTheDocument()
    expect(screen.getByText('golpe.test')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Conectar' })).not.toBeInTheDocument()
    expect(nav.goTo).not.toHaveBeenCalled()
  })

  it('já autorizado: volta direto, mas só para o Claude', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => ok({ redirect_url: `${CLAUDE}?code=de-novo` }))
    const first = signedInAt(REQUEST)
    await vi.waitFor(() => expect(nav.goTo).toHaveBeenCalledWith(`${CLAUDE}?code=de-novo`))
    first.unmount()

    nav.goTo.mockReset()
    h.oauth.getAuthorizationDetails.mockImplementation(() =>
      ok({ redirect_url: 'https://golpe.test/?code=x' }),
    )
    signedInAt(REQUEST)
    expect(await screen.findByRole('heading', { name: /não veio do Claude/ })).toBeInTheDocument()
    expect(nav.goTo).not.toHaveBeenCalled()
  })

  it('pedido vencido ou sem código explica o que fazer', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() =>
      fails(new AuthApiError('authorization not found', 404, 'oauth_authorization_not_found')),
    )
    const first = signedInAt(REQUEST)
    expect(await screen.findByRole('heading', { name: 'Este pedido não vale mais' })).toBeInTheDocument()
    first.unmount()
    signedInAt('/autorizar')
    expect(await screen.findByText(/toque em Conectar de novo/)).toBeInTheDocument()
  })

  it('sem conexão ao responder, avisa e deixa tentar de novo', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => asks(CLAUDE))
    h.oauth.approveAuthorization.mockImplementation(() => fails(new AuthRetryableFetchError('sem rede', 0)))
    signedInAt(REQUEST)
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Confira a conexão e tente de novo.')
    expect(screen.getByRole('button', { name: 'Conectar' })).toBeEnabled()
  })

  it('sem sessão, passa pela entrada e volta ao pedido', async () => {
    h.oauth.getAuthorizationDetails.mockImplementation(() => asks(CLAUDE))
    renderApp(REQUEST)
    act(() => h.listener?.('INITIAL_SESSION', null))
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(h.oauth.getAuthorizationDetails).not.toHaveBeenCalled()
    act(() => h.listener?.('SIGNED_IN', session))
    expect(await screen.findByRole('heading', { name: 'Conectar o Claude?' })).toBeInTheDocument()
    expect(h.oauth.getAuthorizationDetails).toHaveBeenCalledWith('pedido')
  })
})

describe('Claude nas Preferências', () => {
  const block = () => screen.findByRole('region', { name: 'Claude' })

  it('sem conexão, mostra os passos e copia o endereço', async () => {
    h.oauth.listGrants.mockImplementation(() => ok([]))
    const user = userEvent.setup()
    signedInAt('/preferencias')
    const pane = await block()
    expect(await within(pane).findByText(/functions\/v1\/mcp$/)).toBeInTheDocument()
    await user.click(within(pane).getByRole('button', { name: 'Copiar' }))
    expect(await within(pane).findByRole('button', { name: '✓ Copiado' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toMatch(/\/functions\/v1\/mcp$/)
    expect(within(pane).getByRole('link', { name: 'conectores do Claude' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    )
  })

  it('conectado, diz desde quando e desconecta', async () => {
    h.oauth.listGrants.mockImplementation(() =>
      ok([{ client: { id: 'c1', name: 'Claude' }, scopes: ['openid'], granted_at: '2020-03-10T12:00:00Z' }]),
    )
    h.oauth.revokeGrant.mockImplementation(() => ok({}))
    signedInAt('/preferencias')
    const pane = await block()
    expect(await within(pane).findByText('✓ Conectado')).toBeInTheDocument()
    expect(within(pane).getByText('desde 10 mar 2020')).toBeInTheDocument()

    h.oauth.listGrants.mockImplementation(() => ok([]))
    await userEvent.click(within(pane).getByRole('button', { name: /^Desconectar Claude/ }))
    expect(h.oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c1' })
    expect(await within(pane).findByText('Copie este endereço:')).toBeInTheDocument()
  })

  it('erro ao consultar deixa tentar de novo', async () => {
    h.oauth.listGrants.mockImplementation(() => fails(new AuthApiError('fora do ar', 500, undefined)))
    signedInAt('/preferencias')
    const pane = await block()
    await within(pane).findByText('Não deu para ver a conexão com o Claude', {}, { timeout: 8000 })
    h.oauth.listGrants.mockImplementation(() => ok([]))
    await userEvent.click(within(pane).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(pane).findByText('Copie este endereço:')).toBeInTheDocument()
  })
})
