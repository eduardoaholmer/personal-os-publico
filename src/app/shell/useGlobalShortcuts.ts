import { useEffect } from 'react'
import { useNavigate } from 'react-router'

import { useCaptureStore } from '@/features/capture'
import { usePaletteStore } from '@/features/search'

/** G seguido de uma letra: ir para uma seção. Os mesmos atalhos aparecem no ⌘K. */
const GO_TO: Record<string, string> = {
  d: '/',
  t: '/tarefas',
  p: '/projetos',
  a: '/anotacoes',
  e: '/espacos',
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Atalhos globais do desktop: C abre a captura, ⌘K / Ctrl K abre a busca e G + letra
 * navega. Letras soltas não valem enquanto se digita ou com um modal aberto.
 */
export function useGlobalShortcuts() {
  const navigate = useNavigate()

  useEffect(() => {
    let pendingGoAt = 0
    function onKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault()
        if (useCaptureStore.getState().open) return
        usePaletteStore.getState().toggle()
        return
      }
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTyping(event.target) || document.querySelector('dialog[open]')) return

      if (pendingGoAt && Date.now() - pendingGoAt < 1500) {
        pendingGoAt = 0
        const to = GO_TO[key]
        if (to) {
          event.preventDefault()
          void navigate(to)
        }
        return
      }
      if (key === 'g') {
        pendingGoAt = Date.now()
        return
      }
      if (key === 'c') {
        event.preventDefault()
        useCaptureStore.getState().openCapture()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])
}
