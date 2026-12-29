import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { IconCheck } from './icons'

export type EmptyStateTone = 'success' | 'accent' | 'neutral'

export type EmptyStateProps = {
  title: string
  /** Por que está vazio e o que dá para fazer. */
  description?: ReactNode
  /** Próximo passo: um botão primário e, se fizer sentido, um secundário. */
  actions?: ReactNode
  icon?: ReactNode
  tone?: EmptyStateTone
  className?: string
}

const badges: Record<EmptyStateTone, string> = {
  success:
    'bg-success/10 text-success inset-ring inset-ring-success/35 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--success)_50%,transparent)]',
  accent:
    'bg-accent/10 text-link inset-ring inset-ring-accent/35 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--blue)_50%,transparent)]',
  neutral: 'bg-field text-fg-2 inset-ring inset-ring-line-field',
}

export function EmptyState({
  title,
  description,
  actions,
  icon,
  tone = 'success',
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-1 flex-col items-center justify-center gap-2.5 text-center', className)}>
      <span
        aria-hidden="true"
        className={cn('grid size-[52px] place-items-center rounded-[18px]', badges[tone])}
      >
        {icon ?? <IconCheck size={24} />}
      </span>
      <p className="font-display text-widget text-fg-1">{title}</p>
      {description ? (
        <p className="max-w-[280px] text-[13px] leading-normal text-fg-2">{description}</p>
      ) : null}
      {actions ? <div className="mt-1 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  )
}
