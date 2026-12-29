import { useEffect, useRef, useState } from 'react'

/** Movimento reduzido (no sistema ou no app) ou aba escondida: nada de animar em JS. */
export function isCalm() {
  if (document.hidden || document.documentElement.dataset.motion === 'reduced') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** O número sobe até o valor (e desliza quando ele muda). Com movimento reduzido, já aparece pronto. */
export function useCountUp(target: number, ms = 1200): number {
  const [value, setValue] = useState(() => (isCalm() ? target : 0))
  const current = useRef(value)
  useEffect(() => {
    const from = current.current
    if (from === target) return
    const duration = isCalm() ? 0 : ms
    const start = performance.now()
    let frame = requestAnimationFrame(function step(at) {
      const progress = duration ? Math.min(1, Math.max(0, (at - start) / duration)) : 1
      current.current = from + (target - from) * (1 - (1 - progress) ** 3)
      setValue(current.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, ms])
  return value
}
