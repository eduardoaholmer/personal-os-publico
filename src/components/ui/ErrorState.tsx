import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { Button } from './Button'
import { IconWarning } from './icons'

export type ErrorStateProps = {
  /** O que não deu certo, em linguagem simples: "Não deu pra carregar suas tarefas". */
  title: string
  /** O que aconteceu e se os dados estão seguros. */
  description?: ReactNode
  onRetry?: () => void
  retryLabel?: string
  /** Ação de apoio, como um botão de texto "Ver detalhes". */
  secondaryAction?: ReactNode
  className?: string
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = 'Tentar de novo',
  secondaryAction,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn('flex flex-1 flex-col items-center justify-center gap-2.5 text-center', className)}
    >
      <span
        aria-hidden="true"
        className="grid size-[52px] place-items-center rounded-[18px] bg-danger/10 text-danger-fg inset-ring inset-ring-danger/40"
      >
        <IconWarning size={24} />
      </span>
      <p className="font-display text-widget text-fg-1">{title}</p>
      {description ? (
        <p className="max-w-[300px] text-[13px] leading-normal text-fg-2">{description}</p>
      ) : null}
      {onRetry || secondaryAction ? (
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {onRetry ? (
            <Button size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  )
}
