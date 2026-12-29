import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// O jsdom ainda não implementa <dialog> modal.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}

// O jsdom não desenha: as fotos das ideias e a medida dos títulos ficam de fora.
if (typeof HTMLCanvasElement !== 'undefined') HTMLCanvasElement.prototype.getContext = () => null

// Nos testes, toda media query é falsa (layout do celular), mesmo com o matchMedia do jsdom,
// que responde como uma janela de 1024 px. Quem precisa da tela larga troca no próprio teste.
if (typeof window !== 'undefined') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

afterEach(async () => {
  cleanup()
  // Testes das funções do Supabase rodam no ambiente node, sem a fila do app.
  if (typeof window === 'undefined') return
  // Import tardio: a fila tem de usar o Supabase falso que cada arquivo de teste registra.
  const { resetOutbox } = await import('@/lib/sync/outbox')
  resetOutbox()
})
