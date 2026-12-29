import { type CSSProperties } from 'react'

import { cn } from '@/lib/cn'

export type OrbTone = 'blue' | 'cyan' | 'violet' | 'magenta'

export type OrbProps = {
  tone: OrbTone
  /** Posição e tamanho (top, left, right, width, height, opacity). */
  style?: CSSProperties
  className?: string
}

/**
 * Luz ambiente. No máximo 5 por tela, sempre atrás do conteúdo
 * (o pai precisa de `relative overflow-hidden`). Some com transparência reduzida.
 */
export function Orb({ tone, style, className }: OrbProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('orb', className)}
      style={{ '--orb': `var(--rgb-${tone})`, ...style } as CSSProperties}
    />
  )
}
