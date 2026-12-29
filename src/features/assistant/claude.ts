/** O endereço que a pessoa cola no Claude: a função que ele chama (supabase/functions/mcp). */
export const connectorAddress = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/mcp`

/** Onde se adiciona um conector no Claude. */
export const CLAUDE_CONNECTORS = 'https://claude.ai/customize/connectors'

const RETURNS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback']

/**
 * Qualquer programa pode se registrar e pedir acesso com o nome que quiser. O que não dá para fingir é
 * para onde a autorização volta: só vale se for para o próprio Claude.
 */
export function returnsToClaude(address: string | null | undefined): boolean {
  if (!address) return false
  try {
    const { origin, pathname, username, password } = new URL(address)
    return !username && !password && RETURNS.includes(`${origin}${pathname}`)
  } catch {
    return false
  }
}

/** O site de quem pediu, para dizer na recusa. */
export function siteOf(address: string): string {
  try {
    return new URL(address).host || address
  } catch {
    return address
  }
}
