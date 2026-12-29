import { type PointerEvent as ReactPointerEvent, type RefObject, useEffect, useRef, useState } from 'react'

import { swallowClick } from '@/lib/browser'

/** Anda menos que isto: é clique, não arrasto. */
const SLOP = 6
const BACK_MS = 300

/**
 * Com o mouse, o bilhete vai até um dia (`data-drop`). No toque não: arrastar ali rolaria a página, e os
 * dias estão logo embaixo. O mesmo caminho existe em botões e nas teclas de 1 a 7.
 */
export function useSlipDrag(slip: RefObject<HTMLElement | null>, onDrop: (day: string) => void) {
  const [over, setOver] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])

  function start(event: ReactPointerEvent<HTMLElement>) {
    const node = slip.current
    if (!node || event.button !== 0 || event.pointerType === 'touch' || cleanup.current) return
    const from = { x: event.clientX, y: event.clientY }
    const box = node.getBoundingClientRect()
    let moving = false
    let day: string | null = null

    function onMove(move: PointerEvent) {
      const x = move.clientX - from.x
      const y = move.clientY - from.y
      if (!moving && Math.hypot(x, y) < SLOP) return
      if (!moving) {
        moving = true
        setDragging(true)
      }
      if (node)
        Object.assign(node.style, {
          transition: 'transform 0.09s linear',
          transformOrigin: '0 0',
          // Encolhe à direita do ponteiro: o dia embaixo dele continua à vista.
          transform: `translate(${x + from.x - box.left + 14}px, ${y + from.y - box.top + 16}px) rotate(2deg) scale(0.56)`,
        })
      const next = dayAt(move.clientX, move.clientY)
      if (next !== day) {
        day = next
        setOver(next)
      }
    }

    function end() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', onKey)
      cleanup.current = null
      setDragging(false)
      setOver(null)
      if (!node) return
      node.style.transition = `transform ${BACK_MS}ms var(--ease)`
      node.style.transform = ''
      window.setTimeout(() => {
        node.style.transition = ''
        node.style.transformOrigin = ''
      }, BACK_MS)
    }

    function onUp() {
      const to = day
      if (moving) swallowClick()
      // A decisão vem antes: é de onde o bilhete está agora que ele voa.
      if (moving && to) onDrop(to)
      end()
    }

    function onKey(key: KeyboardEvent) {
      if (key.key === 'Escape') end()
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', onKey)
    cleanup.current = end
  }

  return { over, dragging, start }
}

function dayAt(x: number, y: number): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const day = element.closest<HTMLElement>('[data-drop]')?.dataset.drop
    if (day) return day
  }
  return null
}
