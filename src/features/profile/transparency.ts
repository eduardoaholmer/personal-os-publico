import { useEffect } from 'react'

import { useProfile } from './hooks'
import { preferencesOf } from './types'

const STORAGE_KEY = 'personal-os:transparency'

function apply(value: 'system' | 'reduced') {
  if (value === 'reduced') document.documentElement.dataset.transparency = 'reduced'
  else delete document.documentElement.dataset.transparency
}

/** Antes do perfil chegar, usa a última escolha deste aparelho para não piscar vidro. */
export function applyStoredTransparency() {
  apply(localStorage.getItem(STORAGE_KEY) === 'reduced' ? 'reduced' : 'system')
}

/** Mantém `data-transparency` no <html> igual à preferência do perfil. */
export function useTransparencyPreference() {
  const { data } = useProfile()
  const value = data ? (preferencesOf(data).transparency ?? 'system') : undefined
  useEffect(() => {
    if (!value) return
    apply(value)
    localStorage.setItem(STORAGE_KEY, value)
  }, [value])
}
