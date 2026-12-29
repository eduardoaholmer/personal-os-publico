import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'

import { swallowClick } from '@/lib/browser'

import { type Task } from './types'

type Options = {
  /** Soltou num dia da faixa, com o mouse. */
  onDrop: (task: Task, day: string) => void
  /** Deslizou para a direita, com o dedo. */
  onComplete: (task: Task) => void
  /** Deslizou para a esquerda. */
  onWhen: (task: Task, button: HTMLElement) => void
}

/** Anda menos que isto: é clique, não gesto. */
const SLOP = 8
const SWIPE = 84
const SWIPE_MAX = 150
const BACK_MS = 240

/**
 * Atalhos de quem usa mouse ou dedo. Com o mouse, a linha vai até um dia da faixa
 * (`data-day`); com o dedo, para os lados. Os mesmos caminhos existem em botões: a bolinha e a data.
 */
export function useRowGestures(options: Options) {
  const [drag, setDrag] = useState<{ task: Task; over: string | null } | null>(null)
  const ghost = useRef<HTMLElement | null>(null)
  const point = useRef({ x: 0, y: 0 })
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])

  function placeGhost() {
    const { x, y } = point.current
    if (ghost.current) ghost.current.style.translate = `${x + 14}px ${y + 10}px`
  }

  function start(event: ReactPointerEvent<HTMLElement>, task: Task) {
    if (event.button !== 0 || !event.isPrimary || cleanup.current) return
    const item = event.currentTarget
    const row = item.querySelector<HTMLElement>('[data-row]')
    const touch = event.pointerType === 'touch'
    const from = { x: event.clientX, y: event.clientY }
    let moving = false
    let dx = 0
    let over: string | null = null

    function onMove(move: PointerEvent) {
      dx = move.clientX - from.x
      const dy = move.clientY - from.y
      if (!moving) {
        if (Math.hypot(dx, dy) < SLOP) return
        // Na diagonal, quem manda é a rolagem.
        if (touch && Math.abs(dx) < Math.abs(dy) * 1.4) return end()
        moving = true
        if (!touch) setDrag({ task, over: null })
      }
      point.current = { x: move.clientX, y: move.clientY }
      if (touch) {
        if (row) row.style.translate = `${Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, dx))}px`
        item.dataset.swipe = dx > 0 ? 'right' : 'left'
        return
      }
      placeGhost()
      const target = dayAt(move.clientX, move.clientY)
      if (target !== over) {
        over = target
        setDrag({ task, over })
      }
    }

    function end() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', onKey)
      cleanup.current = null
      if (!touch) return setDrag(null)
      if (!row || !moving) return
      row.style.transition = `translate ${BACK_MS}ms var(--ease)`
      row.style.translate = ''
      window.setTimeout(() => {
        row.style.transition = ''
        delete item.dataset.swipe
      }, BACK_MS)
    }

    function onUp() {
      const [moved, to] = [moving, over]
      end()
      if (!moved) return
      swallowClick()
      if (!touch) {
        if (to) options.onDrop(task, to)
      } else if (dx > SWIPE) options.onComplete(task)
      else if (dx < -SWIPE) {
        const button = item.querySelector<HTMLElement>('[data-when]')
        if (button) options.onWhen(task, button)
      }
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

  return {
    drag,
    start,
    ghostRef: (node: HTMLElement | null) => {
      ghost.current = node
      placeGhost()
    },
  }
}

/** O dia da faixa sob o ponteiro, se dá para soltar nele. */
function dayAt(x: number, y: number): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const day = element.closest<HTMLElement>('[data-day]')
    if (day) return day.dataset.past === undefined ? (day.dataset.day ?? null) : null
  }
  return null
}
