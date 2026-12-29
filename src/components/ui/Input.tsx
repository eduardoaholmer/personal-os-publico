import { type InputHTMLAttributes, type Ref, useId } from 'react'

import { cn } from '@/lib/cn'

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  ref?: Ref<HTMLInputElement>
  id?: string
  label: string
  /** Mensagem de erro em linguagem simples. Liga `aria-invalid` e aparece com "!". */
  error?: string
  hint?: string
  /** Classes do contêiner (largura, margens). */
  className?: string
  inputClassName?: string
}

/** Visual de campo compartilhado por Input e Select. */
export const fieldClass =
  'min-h-[46px] w-full rounded-control border border-line-field bg-field px-3.5 text-[14px] text-fg-1 ' +
  'outline-none transition-[border-color,background-color,box-shadow] duration-(--dur-hover) ease-glass ' +
  'placeholder:text-fg-3 disabled:cursor-not-allowed disabled:opacity-50 ' +
  // foco (e o estado forçado usado na referência visual de /design)
  'focus:border-accent/60 focus:bg-accent/8 focus:ring-3 focus:ring-accent/22 ' +
  'data-[state=focus]:border-accent/60 data-[state=focus]:bg-accent/8 data-[state=focus]:ring-3 data-[state=focus]:ring-accent/22 ' +
  // erro
  'aria-invalid:border-danger/60 aria-invalid:bg-danger/6 aria-invalid:focus:ring-danger/22'

export function Input({ id, label, error, hint, className, inputClassName, ...props }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-caption text-fg-2">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(fieldClass, inputClassName)}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-caption font-medium text-danger-fg">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-caption text-fg-3">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
