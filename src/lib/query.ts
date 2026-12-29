import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { type DehydrateOptions, QueryClient } from '@tanstack/react-query'
import { type PersistedClient } from '@tanstack/react-query-persist-client'

import { localDb } from './db'
import { clearShadows } from './sync/outbox'
import { isSensitive } from './sync/sensitive'

/** Quanto tempo os dados das telas principais ficam guardados no aparelho para abrir offline. */
export const OFFLINE_CACHE_MAX_AGE = 7 * 86_400_000
const CACHE_KEY = 'query-cache'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Fica na memória (e no aparelho) o mesmo tempo que o cache offline vale.
        gcTime: OFFLINE_CACHE_MAX_AGE,
        // Sem rede, a query espera a conexão em vez de falhar.
        networkMode: 'offlineFirst',
        retry: 2,
      },
      // A mutação só põe a alteração na fila do aparelho: roda com ou sem rede.
      mutations: { networkMode: 'always' },
    },
  })
}

/**
 * Só consultas entram no cache guardado. Gravação não: quem a guarda é a fila (outbox). Uma
 * gravação restaurada volta sem a função que a executa e seguraria as próximas para sempre.
 * Dado sensível também não: some da memória quando o app fecha. Nem o que a própria consulta marca com
 * `meta: { persist: false }`, como um endereço que abre um arquivo sem login.
 */
export const persistRules: DehydrateOptions = {
  shouldDehydrateQuery: (query) =>
    query.state.status === 'success' && !isSensitive(query.queryKey[0]) && query.meta?.persist !== false,
  shouldDehydrateMutation: () => false,
}

/** Guarda o cache das consultas no IndexedDB (null onde não há IndexedDB, como nos testes). */
export function createPersister() {
  if (!localDb) return null
  const db = localDb
  return createAsyncStoragePersister({
    key: CACHE_KEY,
    throttleTime: 1000,
    // Versões antigas guardavam gravações em espera, que voltavam travadas (ver persistRules).
    deserialize: (text) => {
      const saved = JSON.parse(text) as PersistedClient
      return { ...saved, clientState: { ...saved.clientState, mutations: [] } }
    },
    storage: {
      getItem: async (key) => (await db.kv.get(key))?.value ?? null,
      setItem: async (key, value: string) => void (await db.kv.put({ key, value })),
      removeItem: async (key) => void (await db.kv.delete(key)),
    },
  })
}

/**
 * Dono do cache guardado: se outra conta entrar neste aparelho, o cache antigo é descartado
 * em vez de aparecer por um instante. Lido direto da sessão salva pelo Supabase.
 */
export function cacheOwner(): string {
  try {
    const raw = localStorage.getItem('personal-os-auth')
    const id = raw ? (JSON.parse(raw) as { user?: { id?: string } }).user?.id : undefined
    return id ?? 'anonimo'
  } catch {
    return 'anonimo'
  }
}

/** Ao sair da conta: apaga do aparelho o cache das telas e as cópias do servidor. */
export async function clearOfflineCache() {
  await Promise.all([clearShadows(), localDb?.kv.clear()])
}
