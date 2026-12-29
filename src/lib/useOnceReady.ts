import { useEffect, useRef } from 'react'

/**
 * Quem aperta Enter antes de a tela saber o espaço não perde o pedido: ele espera e acontece assim que dá.
 * `cancel` serve para quando a pessoa volta a escrever.
 */
export function useOnceReady(ready: boolean, run: () => void) {
  const asked = useRef(false)
  useEffect(() => {
    if (!ready || !asked.current) return
    asked.current = false
    run()
  })
  return {
    ask() {
      if (ready) run()
      else asked.current = true
    },
    cancel() {
      asked.current = false
    },
  }
}
