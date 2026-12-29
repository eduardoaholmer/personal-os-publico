import { type HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

export type TagTone = 'blue' | 'cyan' | 'violet' | 'magenta' | 'neutral'

export type TagProps = HTMLAttributes<HTMLSpanElement> & { tone?: TagTone }

const tones: Record<TagTone, string> = {
  blue: 'border-transparent bg-accent/18 text-blue-soft',
  cyan: 'border-transparent bg-cyan/15 text-cyan-soft',
  violet: 'border-transparent bg-violet/18 text-violet-soft',
  magenta: 'border-transparent bg-magenta/16 text-magenta-soft',
  neutral: 'border-line-field bg-field text-fg-2',
}

/** Etiqueta: rótulo livre (stack, assunto). Não indica estado; para estado use StatusPill. */
export function Tag({ tone = 'neutral', className, ...props }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[7px] border px-2.5 py-1 text-caption font-medium',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
