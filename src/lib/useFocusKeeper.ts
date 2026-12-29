import { useEffect, useRef } from 'react'

/**
 * Mudar de grupo ou de coluna troca o item de lugar e o foco se perde. Quem usa teclado continua nele:
 * o foco volta para o mesmo controle assim que ele reaparece. Com mais de um seletor, vale o primeiro que existir.
 */
export function useFocusKeeper() {
  const wanted = useRef<{ selectors: string[]; until: number } | null>(null)
  useEffect(() => {
    if (!wanted.current) return
    if (Date.now() > wanted.current.until) wanted.current = null
    else if (document.activeElement === document.body) {
      let node: HTMLElement | null = null
      for (const selector of wanted.current.selectors) node ??= document.querySelector<HTMLElement>(selector)
      if (!node) return
      node.focus({ preventScroll: true })
      wanted.current = null
    }
  })
  return (...selectors: string[]) => {
    wanted.current = { selectors, until: Date.now() + 1500 }
  }
}
