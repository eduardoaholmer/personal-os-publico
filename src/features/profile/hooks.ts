import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { DEFAULT_TIME_ZONE } from '@/lib/dates'

import { fetchProfile, patchProfile, type ProfilePatch, profileKey } from './api'
import { preferencesOf, type Profile } from './types'

export function useProfile() {
  return useQuery({ queryKey: profileKey, queryFn: fetchProfile, staleTime: 5 * 60_000 })
}

/** Fuso do perfil (padrão America/Sao_Paulo enquanto carrega). */
export function useTimeZone(): string {
  return useProfile().data?.timezone ?? DEFAULT_TIME_ZONE
}

/** Primeiro dia da semana: 0 = domingo, 1 = segunda. */
export function useWeekStart(): number {
  return useProfile().data?.week_start ?? 1
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch: ProfilePatch) => {
      const current = queryClient.getQueryData<Profile>(profileKey)
      if (!current) throw new Error('Perfil ainda não carregou.')
      return patchProfile(current.id, patch)
    },
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: profileKey })
      const previous = queryClient.getQueryData<Profile>(profileKey)
      if (previous) {
        const { preferences, ...fields } = patch
        queryClient.setQueryData<Profile>(profileKey, {
          ...previous,
          ...fields,
          preferences: preferences ? { ...preferencesOf(previous), ...preferences } : previous.preferences,
        })
      }
      return { previous }
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(profileKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: profileKey }),
  })
}
