import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

export type PageHeaderProps = {
  title: ReactNode
  eyebrow?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

/** Cabeçalho de página: rótulo pequeno, título em Manrope e ações à direita. */
export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-8 gap-y-5 px-1 pt-1.5', className)}>
      <div className="flex min-w-0 flex-col gap-3">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1 className="font-display text-[30px] leading-[1.08] font-semibold tracking-[-0.03em] md:text-[44px] md:leading-[1.05]">
          {title}
        </h1>
        {description ? (
          <p className="max-w-[560px] text-[15px] leading-[1.55] text-fg-2 md:text-[15.5px]">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5 max-md:w-full">{actions}</div>
      ) : null}
    </div>
  )
}
