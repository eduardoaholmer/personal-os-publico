import { type KeyboardEvent, type ReactNode, useRef } from 'react'

import { cn } from '@/lib/cn'

export type SegmentedOption<T extends string> = { value: T; label: ReactNode }

export type SegmentedProps<T extends string> = {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  'aria-label': string
  className?: string
}

/**
 * Escolha única entre poucas opções (Dia · Semana · Mês).
 * Semântica de grupo de rádio: Tab entra no item escolhido e as setas trocam a escolha.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  'aria-label': ariaLabel,
}: SegmentedProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const hasChecked = options.some((o) => o.value === value)

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = index === last ? 0 : index + 1
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        next = index === 0 ? last : index - 1
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    const option = options[next]
    if (!option) return
    onChange(option.value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('inline-flex gap-0.5 rounded-full p-[3px] glass', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked || (!hasChecked && index === 0) ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'hit-area min-h-10 cursor-pointer rounded-full border border-transparent bg-transparent px-[18px] text-[13px] font-medium text-fg-2',
              'transition-[background-color,border-color,color] duration-(--dur-control) ease-glass hover:text-fg-1 focus-visible:shadow-focus',
              'aria-checked:border-line-strong aria-checked:bg-fill-active aria-checked:text-fg-1',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
