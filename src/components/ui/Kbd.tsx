import { type HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

/** Atalho de teclado, como "⌘ K" ou "C". */
export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center gap-1 rounded-tag border border-line-field bg-fill-strong px-[9px] py-1 font-sans text-caption font-medium whitespace-nowrap text-fg-1',
        className,
      )}
      {...props}
    />
  )
}
