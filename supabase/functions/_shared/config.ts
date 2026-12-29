/** O que toda função precisa. */
export type ServerConfig = {
  supabaseUrl: string
  /** Chave do servidor: a secreta nova (sb_secret_…) ou a service_role antiga (JWT). */
  serviceKey: string
  /** Endereços do app que podem chamar as funções e receber a volta do Google. */
  appUrls: string[]
}

export type Config = ServerConfig & {
  googleClientId: string
  googleClientSecret: string
  /** Endereço público das funções, usado na volta do Google. */
  functionsUrl: string
}

/** O conector do Claude não recebe a chave do servidor: ele só fala com a chave pública e o token da pessoa. */
export type McpConfig = {
  supabaseUrl: string
  /** A mesma chave que o app usa no navegador: a nova (sb_publishable_…) ou a anon antiga. */
  publicKey: string
  /** Endereço público das funções; é por ele que o Claude chama. */
  functionsUrl: string
  appUrls: string[]
}

/** A leitura do banco pela Pluggy. As chaves são de uma pessoa: só a sessão dela é atendida. */
export type PluggyConfig = { clientId: string; clientSecret: string; itemIds: string[]; ownerId: string }

const trimSlash = (url: string) => url.trim().replace(/\/+$/, '')

type Env = (name: string) => string | undefined

function need(get: Env, name: string, value = get(name)): string {
  if (!value) throw new Error(`Falta a variável ${name}`)
  return value
}

const urlsOf = (get: Env) => need(get, 'APP_URLS').split(',').map(trimSlash).filter(Boolean)
export const functionsUrlOf = (get: Env, supabaseUrl: string) =>
  trimSlash(get('FUNCTIONS_URL') || `${supabaseUrl}/functions/v1`)

export function readMcpConfig(get: Env): McpConfig {
  const supabaseUrl = trimSlash(need(get, 'SUPABASE_URL'))
  return {
    supabaseUrl,
    publicKey: need(get, 'SUPABASE_ANON_KEY', get('SB_PUBLISHABLE_KEY') || get('SUPABASE_ANON_KEY')),
    functionsUrl: functionsUrlOf(get, supabaseUrl),
    appUrls: urlsOf(get),
  }
}

/** Nulo sem PLUGGY_CLIENT_ID: a busca no banco é opcional. Pela metade, falha e diz o que falta. */
export function readPluggyConfig(get: Env): PluggyConfig | null {
  const clientId = get('PLUGGY_CLIENT_ID')
  if (!clientId) return null
  return {
    clientId,
    clientSecret: need(get, 'PLUGGY_CLIENT_SECRET'),
    itemIds: need(get, 'PLUGGY_ITEM_IDS')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
    ownerId: need(get, 'PLUGGY_OWNER_ID').trim(),
  }
}

export function readServerConfig(get: Env): ServerConfig {
  const serviceKey = get('SB_SECRET_KEY') || get('SUPABASE_SERVICE_ROLE_KEY')
  return {
    supabaseUrl: trimSlash(need(get, 'SUPABASE_URL')),
    serviceKey: need(get, 'SUPABASE_SERVICE_ROLE_KEY', serviceKey),
    appUrls: urlsOf(get),
  }
}

export function readConfig(get: Env): Config {
  const server = readServerConfig(get)
  return {
    ...server,
    googleClientId: need(get, 'GOOGLE_CLIENT_ID'),
    googleClientSecret: need(get, 'GOOGLE_CLIENT_SECRET'),
    functionsUrl: functionsUrlOf(get, server.supabaseUrl),
  }
}
