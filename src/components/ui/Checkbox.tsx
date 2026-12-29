import { type InputHTMLAttributes, type ReactNode, type Ref } from 'react'

import { cn } from '@/lib/cn'

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  ref?: Ref<HTMLInputElement>
  label: ReactNode
}

/** Caixa de seleção nativa com o acento azul. A linha inteira (44 px) é clicável. */
export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label
      className={cn('inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-ui text-fg-1', className)}
    >
      <input
        type="checkbox"
        className="m-0 size-[18px] shrink-0 cursor-pointer accent-accent focus-visible:shadow-focus"
        {...props}
      />
      {label}
    </label>
  )
}
