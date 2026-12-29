import { type RefObject, useEffect, useState } from 'react'

/** Se o que está preso no topo (`sticky top-0`) já tem página passando por baixo. */
export function useStuck(ref: RefObject<HTMLElement | null>): boolean {
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || !('IntersectionObserver' in window)) return
    // Com 1 px para fora, ele só deixa de aparecer inteiro quando encosta no topo.
    const observer = new IntersectionObserver(
      ([entry]) =>
        setStuck(Boolean(entry && entry.intersectionRatio < 1 && entry.boundingClientRect.top <= 0)),
      { threshold: [1], rootMargin: '-1px 0px 0px 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return stuck
}
