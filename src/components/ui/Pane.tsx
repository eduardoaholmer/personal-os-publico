import { type ElementType, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/lib/cn'

/** Cartão do visual novo: borda em degradê e luz azul no canto (utility `pane`). */
export function Pane({
  as: Tag = 'section',
  className,
  ...props
}: HTMLAttributes<HTMLElement> & { as?: ElementType }) {
  return <Tag className={cn('pane flex min-w-0 flex-col gap-4 p-[18px] md:p-[22px]', className)} {...props} />
}

/** O nome do cartão e, ao lado, um dado curto sobre ele. */
export const PaneTitle = ({ children, side }: { children: ReactNode; side?: ReactNode }) => (
  <div className="flex min-w-0 items-baseline gap-2.5">
    <h2 className="m-0 font-display text-widget">{children}</h2>
    {side ? <span className="min-w-0 text-[13px] text-fg-3">{side}</span> : null}
  </div>
)
