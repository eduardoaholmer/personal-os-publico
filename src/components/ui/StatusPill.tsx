import { type HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

export type StatusTone = 'success' | 'review' | 'danger' | 'warning' | 'neutral' | 'done' | 'info'

export type StatusPillProps = HTMLAttributes<HTMLSpanElement> & {
  tone: StatusTone
  /**
   * Símbolo que acompanha o texto ("!", "↑", "✓", "●"), para o estado nunca depender só da cor.
   * É decorativo: o texto já diz o estado.
   */
  symbol?: string
}

const tones: Record<StatusTone, string> = {
  success: 'border-success/32 bg-success/10 text-fg-1',
  review: 'border-violet/36 bg-violet/14 text-fg-1',
  danger: 'border-danger/45 bg-danger/12 text-danger-soft',
  warning: 'border-warning/30 bg-warning/10 text-warning-fg',
  neutral: 'border-line-field bg-field text-fg-2',
  done: 'border-success/28 bg-success/8 text-success-soft',
  info: 'border-accent/30 bg-accent/10 text-fg-1',
}

export function StatusPill({ tone, symbol, className, children, ...props }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-medium whitespace-nowrap',
        tones[tone],
        className,
      )}
      {...props}
    >
      {symbol ? <span aria-hidden="true">{symbol}</span> : null}
      {children}
    </span>
  )
}
