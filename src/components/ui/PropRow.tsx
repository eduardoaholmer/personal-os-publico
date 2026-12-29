import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useId } from 'react'

import { cn } from '@/lib/cn'

import { IconChevronUpDown } from './icons'

const control =
  'min-h-11 min-w-0 flex-1 rounded-item border-0 bg-transparent text-right text-fg-1 outline-none focus-visible:shadow-focus'

function Row({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="border-t border-divider first:border-t-0">
      <div className="relative flex min-h-12 items-center gap-3 text-[14px]">
        <label htmlFor={id} className="shrink-0 text-fg-3">
          {label}
        </label>
        {children}
      </div>
      {error ? (
        <p id={`${id}-erro`} className="m-0 pb-2.5 text-right text-caption font-medium text-danger-fg">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Uma propriedade: o nome de um lado, a escolha do outro. */
export function PropSelect({ label, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <Row id={id} label={label}>
      <select
        id={id}
        className={cn(
          control,
          'cursor-pointer appearance-none truncate pr-6 [text-align-last:right] [&>option]:bg-surface-solid',
        )}
        {...props}
      />
      <IconChevronUpDown
        size={14}
        className="pointer-events-none absolute top-1/2 right-0.5 -translate-y-1/2 text-fg-3"
      />
    </Row>
  )
}

/** Uma propriedade que se escreve. */
export function PropInput({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId()
  return (
    <Row id={id} label={label} error={error}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erro` : undefined}
        className={cn(control, 'px-1 [color-scheme:dark]')}
        {...props}
      />
    </Row>
  )
}
