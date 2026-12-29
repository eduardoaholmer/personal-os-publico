import { cn } from '@/lib/cn'

import { colorOf } from '../appearance'

/** Quadradinho com a cor do espaço. Decorativo: o nome do espaço sempre vem junto. */
export function WorkspaceDot({
  color,
  size = 'md',
  glow = false,
  className,
}: {
  color: string
  size?: 'sm' | 'md'
  glow?: boolean
  className?: string
}) {
  const c = colorOf(color)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block shrink-0',
        size === 'sm' ? 'size-2 rounded-[3px]' : 'size-2.5 rounded-[4px]',
        c.dot,
        glow && c.glow,
        className,
      )}
    />
  )
}
