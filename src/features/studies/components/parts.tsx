import { type ReactNode } from 'react'

import { IconCheck } from '@/components/ui'
import { cn } from '@/lib/cn'

/** Número grande com a unidade menor e apagada ao lado. */
export const Big = ({
  children,
  of,
  className,
}: {
  children: ReactNode
  of?: ReactNode
  className: string
}) => (
  <span className={cn('font-display leading-none font-semibold tracking-[-0.025em] tabular', className)}>
    {children}
    {of ? <span className="ml-1.5 text-[16px] font-medium tracking-normal text-fg-3">{of}</span> : null}
  </span>
)

/** Título do cartão e, ao lado ou na ponta, um complemento apagado. */
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <h2 className="m-0 font-display text-widget">{title}</h2>
    {children}
  </div>
)

/** A bolinha da aula: cheia é feita, amarela é a de agora. */
export const Dot = ({ done, now }: { done: boolean; now: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      'grid size-6 shrink-0 place-items-center rounded-full',
      done
        ? 'text-on-step step-up'
        : now
          ? 'shadow-lume inset-ring-2 inset-ring-lume'
          : 'inset-ring-[1.5px] inset-ring-line-strong',
    )}
  >
    {done ? <IconCheck size={14} /> : null}
  </span>
)
