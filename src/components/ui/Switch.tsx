import { type ButtonHTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/lib/cn'

export type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'children' | 'role'> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: ReactNode
}

/** Interruptor liga/desliga. O botão é a linha inteira (trilho + rótulo), com 44 px de altura. */
export function Switch({ checked, onCheckedChange, label, className, onClick, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) onCheckedChange(!checked)
      }}
      className={cn(
        'group inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-left text-ui text-fg-1 focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative h-[26px] w-11 shrink-0 rounded-full bg-track inset-ring inset-ring-line-strong',
          'transition-shadow duration-(--dur-control) ease-glass',
          'group-aria-checked:bg-linear-to-r group-aria-checked:from-accent group-aria-checked:to-violet group-aria-checked:shadow-switch group-aria-checked:inset-ring-0',
          'group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent',
        )}
      >
        <span
          className={cn(
            'absolute top-[3px] left-[3px] size-5 rounded-full bg-fg-2',
            'transition-[translate,background-color] duration-(--dur-control) ease-glass',
            'group-aria-checked:translate-x-[18px] group-aria-checked:bg-fg-1',
          )}
        />
      </span>
      <span>{label}</span>
    </button>
  )
}
