import {
  AuthError,
  isAuthPKCECodeVerifierMissingError,
  isAuthRetryableFetchError,
} from '@supabase/supabase-js'

import { disablePush } from '@/features/reminders'
import { clearOfflineCache } from '@/lib/query'
import { getSupabase } from '@/lib/supabase'

const NEXT_KEY = 'personal-os:auth-next'
const PENDING_KEY = 'personal-os:auth-pending-email'

/** Para onde o link do e-mail volta. Precisa estar na lista de redirecionamentos do Supabase. */
export function callbackUrl() {
  return `${window.location.origin}/auth/callback`
}

/** Envia o link mágico (e o código de 6 dígitos). O primeiro acesso cria a conta. */
export async function sendMagicLink(email: string, next?: string) {
  rememberNext(next)
  const { error } = await getSupabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl(), shouldCreateUser: true },
  })
  if (error) throw error
}

/** Entra com o código do e-mail: funciona mesmo abrindo o e-mail em outro aparelho. */
export async function verifyEmailCode(email: string, token: string) {
  const { error } = await getSupabase().auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw error
}

const exchanges = new Map<string, Promise<void>>()

/** Troca o código do link por uma sessão, uma vez só por código (o StrictMode monta a tela duas vezes). */
export function exchangeCode(code: string): Promise<void> {
  let exchange = exchanges.get(code)
  if (!exchange) {
    exchange = getSupabase()
      .auth.exchangeCodeForSession(code)
      .then(({ error }) => {
        if (error) throw error
      })
    exchanges.set(code, exchange)
  }
  return exchange
}

/**
 * Sai só deste aparelho: sair no celular não derruba a sessão do computador.
 * Apaga as cópias dos dados guardadas para uso offline. Alterações que ainda não subiram
 * ficam na fila, presas a esta conta, e sobem quando ela entrar de novo.
 */
export async function signOut() {
  // Quem saiu não recebe mais aviso aqui. Falhar nisso não impede de sair.
  await disablePush().catch(() => {})
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  if (error) throw error
  await clearOfflineCache()
}

/** Aceita só caminhos internos, para o link não virar um redirecionamento aberto. */
export function safeNext(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null
  if (path.startsWith('/entrar') || path.startsWith('/auth/')) return null
  return path
}

function rememberNext(next?: string) {
  const path = safeNext(next)
  try {
    if (path) localStorage.setItem(NEXT_KEY, path)
    else localStorage.removeItem(NEXT_KEY)
  } catch {
    // Armazenamento bloqueado: depois de entrar, vai para o início.
  }
}

/** Página que a pessoa tentou abrir antes de entrar (o link pode abrir em outra aba). */
export function peekNext(): string {
  try {
    return safeNext(localStorage.getItem(NEXT_KEY)) ?? '/'
  } catch {
    return '/'
  }
}

/** E-mail à espera do código: sobrevive a recarregar (comum ao voltar do app de e-mail no celular). */
export function readPendingEmail(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY)
  } catch {
    return null
  }
}

export function writePendingEmail(email: string | null) {
  try {
    if (email) sessionStorage.setItem(PENDING_KEY, email)
    else sessionStorage.removeItem(PENDING_KEY)
  } catch {
    // Sem armazenamento: o passo do código só dura até recarregar.
  }
}

/** Mensagens de erro em linguagem simples, a partir dos códigos do Supabase Auth. */
export function authErrorMessage(error: unknown): string {
  if (isAuthRetryableFetchError(error) || error instanceof TypeError) {
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.'
  }
  if (isAuthPKCECodeVerifierMissingError(error)) return SAME_DEVICE
  const code = error instanceof AuthError ? error.code : typeof error === 'string' ? error : undefined
  switch (code) {
    case 'over_email_send_rate_limit':
      // No Supabase da nuvem sem SMTP próprio o limite é por hora, não por minuto.
      return 'Limite de e-mails atingido por agora. Tente de novo mais tarde; um link que já chegou continua valendo por 1 hora.'
    case 'over_request_rate_limit':
      return 'Muitos pedidos seguidos. Espere um minuto e tente de novo.'
    case 'otp_expired':
      return 'Esse link ou código expirou ou já foi usado. Peça um novo.'
    case 'signup_disabled':
      return 'Esse e-mail ainda não tem acesso a este Personal OS.'
    case 'email_address_invalid':
      return 'Esse e-mail não parece válido.'
    case 'flow_state_not_found':
    case 'flow_state_expired':
    case 'bad_code_verifier':
      return SAME_DEVICE
    default:
      return 'Não deu para entrar agora. Tente de novo em instantes.'
  }
}

const SAME_DEVICE =
  'Esse link precisa ser aberto no mesmo aparelho e navegador em que você pediu. Em outro aparelho, use o código do e-mail.'
