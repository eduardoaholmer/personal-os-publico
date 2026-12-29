import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from 'react'

import { swallowClick } from '@/lib/browser'

const SLOP = 8
/** Daqui para lá, soltar muda de coluna. */
const FAR = 84
const BACK_MS = 240

/**
 * Deslizar um cartão com o dedo: para a direita vai para a coluna seguinte, para a esquerda volta uma.
 * O que se move é o próprio cartão (`data-swipe`); os mesmos caminhos existem no botão e nos detalhes.
 */
export function useSwipe(can: { next: boolean; back: boolean }, onSwipe: (step: 1 | -1) => void) {
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])

  return function start(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType !== 'touch' || !event.isPrimary || cleanup.current) return
    const card = event.currentTarget
    const from = { x: event.clientX, y: event.clientY }
    let moving = false
    let dx = 0

    function onMove(move: PointerEvent) {
      dx = move.clientX - from.x
      const dy = move.clientY - from.y
      if (!moving) {
        if (Math.hypot(dx, dy) < SLOP) return
        // Na diagonal, quem manda é a rolagem.
        if (Math.abs(dx) < Math.abs(dy) * 1.4) return end()
        moving = true
      }
      // Sem coluna daquele lado, o cartão resiste.
      if (dx > 0 ? !can.next : !can.back) dx /= 5
      card.style.translate = `${dx}px`
      card.dataset.swipe = Math.abs(dx) > FAR ? 'armed' : 'moving'
    }
    function end() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', end)
      cleanup.current = null
      if (!moving) return
      card.style.transition = `translate ${BACK_MS}ms var(--ease)`
      card.style.translate = ''
      window.setTimeout(() => {
        card.style.transition = ''
        delete card.dataset.swipe
      }, BACK_MS)
    }
    function onUp() {
      const [moved, far] = [moving, Math.abs(dx) > FAR]
      end()
      if (!moved) return
      swallowClick()
      if (far) onSwipe(dx > 0 ? 1 : -1)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', end)
    cleanup.current = end
  }
}
