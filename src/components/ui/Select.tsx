import { type ReactNode, type Ref, type SelectHTMLAttributes, useId } from 'react'

import { cn } from '@/lib/cn'

import { IconChevronUpDown } from './icons'
import { fieldClass } from './Input'

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  ref?: Ref<HTMLSelectElement>
  id?: string
  label: string
  hint?: string
  className?: string
  children: ReactNode
}

/** Lista nativa (melhor no celular e no leitor de tela) com o visual dos campos. */
export function Select({ id, label, hint, className, children, ...props }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const hintId = hint ? `${selectId}-hint` : undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={selectId} className="text-caption text-fg-2">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-describedby={hintId}
          className={cn(fieldClass, 'cursor-pointer appearance-none pr-10 [&>option]:bg-surface-solid')}
          {...props}
        >
          {children}
        </select>
        <IconChevronUpDown
          size={16}
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-fg-3"
        />
      </div>
      {hint ? (
        <p id={hintId} className="text-caption text-fg-3">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
