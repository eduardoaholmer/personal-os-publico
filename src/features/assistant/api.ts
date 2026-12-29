import { AuthError, isAuthRetryableFetchError } from '@supabase/supabase-js'

import { getSupabase } from '@/lib/supabase'

/** Um pedido de acesso, ou o endereço de volta quando a pessoa já tinha autorizado. */
export type AccessRequest = { returnTo: string; email: string } | { granted: string }

export type Grant = { clientId: string; name: string; since: string }

export async function fetchAccessRequest(id: string): Promise<AccessRequest> {
  const { data, error } = await getSupabase().auth.oauth.getAuthorizationDetails(id)
  if (error) throw error
  if ('redirect_url' in data) return { granted: data.redirect_url }
  return { returnTo: data.redirect_uri, email: data.user.email }
}

/** Responde ao pedido e devolve o endereço de volta. Quem confere se ele é do Claude é a tela. */
export async function answerAccessRequest(id: string, allow: boolean): Promise<string> {
  const { oauth } = getSupabase().auth
  const options = { skipBrowserRedirect: true }
  const { data, error } = allow
    ? await oauth.approveAuthorization(id, options)
    : await oauth.denyAuthorization(id, options)
  if (error) throw error
  return data.redirect_url
}

export async function fetchGrants(): Promise<Grant[]> {
  const { data, error } = await getSupabase().auth.oauth.listGrants()
  if (error) throw error
  return data
    .map(({ client, granted_at }) => ({ clientId: client.id, name: client.name, since: granted_at }))
    .sort((a, b) => b.since.localeCompare(a.since))
}

export async function revokeGrant(clientId: string): Promise<void> {
  const { error } = await getSupabase().auth.oauth.revokeGrant({ clientId })
  if (error) throw error
}

/** O servidor respondeu e não aceitou: o pedido venceu ou não existe. Sem resposta, é a conexão. */
export const isOver = (error: unknown) => error instanceof AuthError && !isAuthRetryableFetchError(error)
