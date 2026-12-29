import { type CSSProperties } from 'react'

import { cn } from '@/lib/cn'

const TONES = {
  /** Na ficha, antes do treino. */
  plain: 'plate',
  done: 'plate-done',
  now: 'plate-now',
  todo: 'plate-todo',
  /** O que a ficha pede hoje, no gráfico e na semana. */
  plan: 'plate-plan',
  /** Miniaturas: sem volume. */
  flat: 'bg-plate-flat',
  hole: 'bg-plate-hole inset-ring inset-ring-plate-line',
} as const

export type PlateTone = keyof typeof TONES

/** Uma anilha: uma série. É desenho; o texto ao lado diz o mesmo. */
export function Plate({
  tone = 'plain',
  height = 100,
  className,
  delay,
}: {
  tone?: PlateTone
  /** Em % da barra (veja `plateHeight`). */
  height?: number
  /** A largura e o canto vêm daqui. */
  className: string
  /** Entra na barra com este atraso, em ms. */
  delay?: number
}) {
  return (
    <i
      aria-hidden="true"
      className={cn(
        'relative z-1 block transition-[height] duration-(--dur-panel) ease-glass',
        TONES[tone],
        delay !== undefined && 'animate-load',
        className,
      )}
      style={{ height: `${height}%`, animationDelay: delay ? `${delay}ms` : undefined } as CSSProperties}
    />
  )
}
