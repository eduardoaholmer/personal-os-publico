import { type RefObject, useLayoutEffect, useRef } from 'react'

import { isCalm } from './useCountUp'

const GLIDE_MS = 320

/**
 * Quando `order` muda, cada item (`data-task`, ou outro `data-…`) desliza do lugar onde estava até o
 * novo, mesmo em outro grupo ou coluna. O que chega aparece aos poucos. Com movimento reduzido, só
 * trocam. `still` cala o movimento enquanto alguém arrasta: o lugar já está sendo mudado à mão.
 */
export function useGlide(
  ref: RefObject<HTMLElement | null>,
  order: string,
  { item: name = 'task', still = false }: { item?: string; still?: boolean } = {},
) {
  const places = useRef(new Map<string, { x: number; y: number }>())
  const shown = useRef(order)
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const before = places.current
    const from = root.getBoundingClientRect()
    const changed = shown.current !== order && before.size > 0 && !still && !isCalm()
    const now = new Map<string, { x: number; y: number }>()
    for (const item of root.querySelectorAll<HTMLElement>(`[data-${name}]`)) {
      const id = item.dataset[name] as string
      const box = item.getBoundingClientRect()
      const place = { x: box.left - from.left, y: box.top - from.top }
      now.set(id, place)
      if (!changed) continue
      const old = before.get(id)
      if (old && old.x === place.x && old.y === place.y) continue
      item.animate?.(
        old
          ? [{ transform: `translate(${old.x - place.x}px, ${old.y - place.y}px)` }, { transform: 'none' }]
          : [{ opacity: 0 }, { opacity: 1 }],
        { duration: GLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      )
    }
    places.current = now
    shown.current = order
  })
}
