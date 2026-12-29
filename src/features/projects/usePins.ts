import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { swallowClick } from '@/lib/browser'

import { spreadLabels } from './track'
import { type Milestone } from './types'

/** Põe cada nome (`data-name`) junto do seu losango, sem encostar no vizinho. Mede depois de desenhar. */
export function useNamePlaces(rail: RefObject<HTMLDivElement | null>) {
  function place() {
    const root = rail.current
    if (!root) return
    const width = root.clientWidth
    const names = [...root.querySelectorAll<HTMLElement>('[data-name]')].map((node) => {
      node.style.width = ''
      return { node, center: (Number(node.dataset.center) / 100) * width, width: 0 }
    })
    for (const name of names) name.width = name.node.offsetWidth + 2
    names.sort((a, b) => a.center - b.center)
    const boxes = spreadLabels(names, width)
    boxes.forEach((box, i) => {
      const { node, center } = names[i] as (typeof names)[number]
      const next = boxes[i + 1]
      const before = boxes[i - 1]
      const squeezed =
        (next && box.left + box.width > next.left) || (before && before.left + before.width > box.left)
      // Sem lugar para os dois, some o do marco já feito. O nome continua no botão.
      node.style.opacity = squeezed && 'done' in node.dataset ? '0' : ''
      node.style.left = `${box.left - center + 22}px`
      node.style.width = `${box.width}px`
    })
  }
  useLayoutEffect(place)
  useEffect(() => {
    const root = rail.current
    if (!root || !('ResizeObserver' in window)) return
    const watch = new ResizeObserver(place)
    watch.observe(root)
    // Com a fonte certa, os nomes mudam de largura.
    void document.fonts?.ready.then(place)
    return () => watch.disconnect()
    // `place` só lê o que está na tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Anda menos que isto: é clique. */
const SLOP = 6

/** Arrastar o losango com o mouse. No toque ele abre o marco, e a data muda no campo; Esc desiste. */
export function usePinDrag(
  /** O dia para onde vai um marco de `from`, arrastado `dx` pixels. */
  dayAt: (from: string, dx: number) => string,
  onMove: (milestone: Milestone, day: string) => void,
) {
  const [drag, setDrag] = useState<{ id: string; day: string } | null>(null)
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])

  function start(event: ReactPointerEvent<HTMLElement>, milestone: Milestone, from: string) {
    if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch' || cleanup.current) return
    const x = event.clientX
    let day: string | null = null

    function move(next: PointerEvent) {
      const dx = next.clientX - x
      if (day === null && Math.abs(dx) < SLOP) return
      day = dayAt(from, dx)
      setDrag({ id: milestone.id, day })
    }
    function end() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', onKey)
      cleanup.current = null
      setDrag(null)
    }
    function drop() {
      const to = day
      end()
      if (to === null) return
      swallowClick()
      if (to !== from) onMove(milestone, to)
    }
    function onKey(key: KeyboardEvent) {
      if (key.key !== 'Escape' || day === null) return
      end()
      // O botão ainda vai subir: esse clique não é para abrir o marco.
      window.addEventListener('pointerup', swallowClick, { once: true })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', onKey)
    cleanup.current = end
  }

  return { drag, start }
}
