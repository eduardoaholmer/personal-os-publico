import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { toast } from '@/components/ui'
import { goTo, postTo } from '@/lib/browser'
import { getSupabase } from '@/lib/supabase'
import { useOnline } from '@/lib/sync/useOnline'

import { asRepo, isMoving, type Repo } from './code'

export const reposKey = ['project-repos'] as const
export const githubKey = ['github-status'] as const
const reachKey = ['github-reach'] as const

const CHECK_CONNECTION = 'Confira a conexão e tente de novo.'

/** O servidor não alcança mais o GitHub em nome da pessoa: é preciso conectar de novo. */
export class NoAccessError extends Error {}

/** Um pedido à função `github`, a única que fala com o GitHub. */
async function ask<T>(route: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>(`github/${route}`, { body })
  if (!error && data) return data
  const status = (error as { context?: { status?: number } } | null)?.context?.status
  throw status === 409 ? new NoAccessError() : (error ?? new Error('Resposta vazia do servidor.'))
}

async function fetchRepos(): Promise<Repo[]> {
  const { data, error } = await getSupabase().from('project_repos').select('*')
  if (error) throw error
  return data.map(asRepo)
}

const MOVING_MS = 15_000
const CALM_MS = 60_000

/**
 * O repositório de cada projeto, lido do banco. Quem o atualiza é o servidor, quando o GitHub avisa.
 * `live`: a aba está aberta, e a tela acompanha.
 */
export function useRepos(live = false) {
  return useQuery({
    queryKey: reposKey,
    queryFn: fetchRepos,
    refetchInterval: ({ state }) => {
      const moving = state.data?.some(isMoving)
      return moving ? MOVING_MS : live ? CALM_MS : false
    },
  })
}

export const useRepo = (projectId: string, live = false) => {
  const { data, isError, refetch } = useRepos(live)
  return {
    repo: data?.find((one) => one.project_id === projectId),
    loaded: data !== undefined,
    isError,
    refetch,
  }
}

/** Abrir a aba manda olhar o GitHub de novo. O servidor segura a uma vez por minuto. */
export function useFreshRepo(projectId: string, enabled: boolean) {
  const queryClient = useQueryClient()
  const online = useOnline()
  return useQuery({
    queryKey: ['github-refresh', projectId],
    queryFn: async () => {
      const { read } = await ask<{ read: number }>('refresh', { projectId })
      if (read) await queryClient.invalidateQueries({ queryKey: reposKey })
      return read
    },
    enabled: enabled && online,
    staleTime: CALM_MS,
    // Se um aviso do GitHub se perder no meio de uma publicação, a placa não fica presa em "Publicando".
    refetchInterval: () =>
      queryClient.getQueryData<Repo[]>(reposKey)?.some((one) => one.project_id === projectId && isMoving(one))
        ? CALM_MS
        : false,
    retry: false,
    meta: { persist: false },
  })
}

export type GitHubStatus = { connected: boolean; account: string | null; app_url: string | null }

export function useGitHubStatus(enabled = true) {
  return useQuery({
    queryKey: githubKey,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('github_status')
      if (error) throw error
      return data as unknown as GitHubStatus
    },
    enabled,
    staleTime: 60_000,
  })
}

export type Reachable = { id: number; name: string; private: boolean; moved_at: string | null }

/** Os repositórios que a pessoa liberou para o app. */
export function useReachable(enabled: boolean) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: reachKey,
    queryFn: async () => {
      try {
        return (await ask<{ repos: Reachable[] }>('repos')).repos
      } catch (error) {
        if (error instanceof NoAccessError) void queryClient.invalidateQueries({ queryKey: githubKey })
        throw error
      }
    },
    enabled,
    retry: false,
    meta: { persist: false },
  })
}

export function useGitHub() {
  const queryClient = useQueryClient()
  const forget = (...keys: (readonly string[])[]) =>
    Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))

  /** Vai ao GitHub e volta para `path`. Na primeira vez, leva junto o pedido de registro do app. */
  const connect = useMutation({
    mutationFn: (path: string) =>
      ask<{ url: string; manifest?: string }>('start', { returnTo: `${window.location.origin}${path}` }),
    onSuccess: ({ url, manifest }) => (manifest ? postTo(url, { manifest }) : goTo(url)),
    onError: () => toast({ message: 'Não deu para abrir o GitHub', detail: CHECK_CONNECTION }),
  })

  const link = useMutation({
    mutationFn: ({ projectId, repo }: { projectId: string; repo: Reachable }) =>
      ask<{ ok: boolean }>('link', { projectId, repoId: repo.id }),
    onSuccess: () => forget(reposKey),
    onError: (error, { repo }) => {
      toast({
        message: `Não deu para ligar ${repo.name}`,
        detail: error instanceof NoAccessError ? 'O GitHub não deixou o app ler.' : CHECK_CONNECTION,
      })
      return forget(githubKey, reachKey)
    },
  })

  const unlink = useMutation({
    mutationFn: async (repo: Repo) => {
      const { error } = await getSupabase().rpc('github_unlink', { p_project: repo.project_id })
      if (error) throw error
    },
    onSuccess: async (_data, { full_name }) => {
      await forget(reposKey, ['tasks'])
      toast({ message: 'Repositório desligado', detail: `${full_name} continua igual no GitHub` })
    },
    onError: () => toast({ message: 'Não deu para desligar', detail: CHECK_CONNECTION }),
  })

  const disconnect = useMutation({
    mutationFn: () => ask<{ ok: boolean }>('disconnect'),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: reachKey })
      await forget(githubKey, reposKey)
      toast({ message: 'GitHub desconectado', detail: 'O app não lê mais nenhum repositório seu.' })
    },
    onError: () => toast({ message: 'Não deu para desconectar', detail: CHECK_CONNECTION }),
  })

  return { connect, link, unlink, disconnect }
}

const BACK: Record<string, string> = {
  negado: 'Nenhum repositório foi liberado. Nada mudou.',
  estado: 'O pedido de conexão expirou. Tente de novo.',
  falha: 'Não deu para conectar agora. Tente de novo.',
}

export type GitHubReturn = { ok: boolean; text: string }

/** Lê ?github=… da volta do GitHub, guarda a mensagem e limpa o endereço. */
export function useGitHubReturn(): GitHubReturn | null {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [back] = useState((): GitHubReturn | null => {
    const github = params.get('github')
    if (github === 'conectado') return { ok: true, text: 'GitHub conectado.' }
    if (github !== 'erro') return null
    return { ok: false, text: BACK[params.get('motivo') ?? ''] ?? (BACK.falha as string) }
  })
  useEffect(() => {
    if (!params.has('github')) return
    for (const queryKey of [githubKey, reachKey, reposKey]) void queryClient.invalidateQueries({ queryKey })
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('github')
        next.delete('motivo')
        return next
      },
      { replace: true },
    )
  }, [params, queryClient, setParams])
  return back
}
