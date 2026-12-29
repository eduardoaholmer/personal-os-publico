import { useEffect, useState } from 'react'

/**
 * Quanto o teclado do celular cobre do pé da tela, em px. O que é fixo embaixo fica atrás dele
 * (no iPhone sempre, no Android também): quem usa isto sobe junto.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const measure = () => {
      const covered = window.innerHeight - view.height * view.scale - view.offsetTop
      // A barra do navegador também muda a altura; teclado é bem mais que isso.
      setInset(covered > 120 ? Math.round(covered) : 0)
    }
    measure()
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => {
      view.removeEventListener('resize', measure)
      view.removeEventListener('scroll', measure)
    }
  }, [])
  return inset
}
