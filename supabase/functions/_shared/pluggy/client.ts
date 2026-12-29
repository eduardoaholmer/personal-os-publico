/** Leitura da Pluggy (Open Finance). Só consulta: nenhuma rota daqui muda algo no banco ou na Pluggy. */

const API = 'https://api.pluggy.ai'
/** A chave vale duas horas; renova com folga. */
const KEY_TTL_MS = 90 * 60_000
/** 500 lançamentos por página: muito acima de um ano de uma pessoa, e um freio se o cursor não andar. */
const MAX_PAGES = 20

/** O que a Pluggy manda, só com os campos usados. */
export type PluggyItem = { connector?: { name?: string } | null; lastUpdatedAt?: string | null }
export type PluggyAccount = {
  id: string
  type: 'BANK' | 'CREDIT'
  name: string
  marketingName?: string | null
  bankData?: { transferNumber?: string | null } | null
  creditData?: { balanceCloseDate?: string | null; balanceDueDate?: string | null } | null
}
export type PluggyBill = { id: string; dueDate: string; totalAmount: number }
export type PluggyTransaction = {
  id: string
  providerId?: string | null
  date: string
  description: string
  amount: number
  amountInAccountCurrency?: number | null
  currencyCode: string
  type: 'DEBIT' | 'CREDIT'
  status?: string | null
  creditCardMetadata?: {
    installmentNumber?: number | null
    totalInstallments?: number | null
    billId?: string | null
  } | null
}

/** A chave venceu, foi trocada ou o acesso foi revogado: só a pessoa resolve, no Passport. */
export class PluggyAccessError extends Error {}

export type PluggyClient = {
  item(id: string): Promise<PluggyItem>
  accounts(itemId: string): Promise<PluggyAccount[]>
  bills(accountId: string): Promise<PluggyBill[]>
  transactions(accountId: string, from: string): Promise<PluggyTransaction[]>
}

export function createPluggyClient(
  fetchFn: typeof fetch,
  credentials: { clientId: string; clientSecret: string },
  now: () => number,
): PluggyClient {
  let key: { value: string; until: number } | null = null

  async function apiKey(): Promise<string> {
    if (key && key.until > now()) return key.value
    const res = await fetchFn(`${API}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    if ([400, 401, 403].includes(res.status)) throw new PluggyAccessError('credencial recusada')
    if (!res.ok) throw new Error(`pluggy auth ${res.status}`)
    const { apiKey: value } = (await res.json()) as { apiKey: string }
    key = { value, until: now() + KEY_TTL_MS }
    return value
  }

  async function get<T>(path: string, params: Record<string, string> = {}, retry = true): Promise<T> {
    const query = new URLSearchParams(params).toString()
    const res = await fetchFn(`${API}/${path}${query ? `?${query}` : ''}`, {
      headers: { 'X-API-KEY': await apiKey() },
    })
    if (res.status === 401 || res.status === 403) {
      // A chave guardada pode ter caído antes da hora: tenta uma vez com outra.
      key = null
      if (retry) return get(path, params, false)
      throw new PluggyAccessError(`sem acesso a ${path.split('/')[0]}`)
    }
    if (!res.ok) throw new Error(`pluggy ${path.split('/')[0]} ${res.status}`)
    return (await res.json()) as T
  }

  return {
    item: (id) => get(`items/${encodeURIComponent(id)}`),
    accounts: async (itemId) => (await get<{ results: PluggyAccount[] }>('accounts', { itemId })).results,
    bills: async (accountId) => (await get<{ results: PluggyBill[] }>('bills', { accountId })).results,
    async transactions(accountId, from) {
      const all: PluggyTransaction[] = []
      let after: string | null = null
      for (let page = 0; page < MAX_PAGES; page++) {
        const params: Record<string, string> = { accountId, dateFrom: from }
        if (after) params.after = after
        const { results, next } = await get<{ results: PluggyTransaction[]; next: string | null }>(
          'v2/transactions',
          params,
        )
        all.push(...results)
        after = next ? new URL(next, API).searchParams.get('after') : null
        if (!after) return all
      }
      // Metade de um extrato parece um extrato inteiro: melhor falhar do que enganar.
      throw new Error('pluggy: páginas demais')
    },
  }
}
