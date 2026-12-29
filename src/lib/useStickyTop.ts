import { type RefObject, useLayoutEffect, useState } from 'react'

const MARGIN = 20

/**
 * Onde o painel preso ao lado para: perto do alto, ou mais acima quando ele é mais alto que a janela, para o
 * fim dele aparecer ao rolar.
 */
export function useStickyTop(ref: RefObject<HTMLElement | null>): number {
  const [top, setTop] = useState(MARGIN)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => setTop(Math.min(MARGIN, window.innerHeight - element.offsetHeight - MARGIN))
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [ref])
  return top
}
