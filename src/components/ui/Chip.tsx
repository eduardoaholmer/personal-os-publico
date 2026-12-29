import { type ButtonHTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { IconClose } from './icons'

type ChipBase = {
  children: ReactNode
  /** Cor do marcador quadrado, como `var(--ws-pessoal)`. Sempre acompanha o nome. */
  dot?: string
  className?: string
}

/** Chip de filtro: liga e desliga (`aria-pressed`). */
type ToggleChipProps = ChipBase &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & {
    pressed?: boolean
    onRemove?: never
  }

/** Chip removível: mostra algo que foi entendido e oferece × para desfazer. */
type RemovableChipProps = ChipBase & {
  onRemove: () => void
  /** Nome do botão ×, por exemplo "Remover data". */
  removeLabel: string
}

export type ChipProps = ToggleChipProps | RemovableChipProps

function Dot({ color }: { color: string }) {
  return (
    <span aria-hidden="true" className="size-2 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />
  )
}

export function Chip(props: ChipProps) {
  if ('onRemove' in props && props.onRemove) {
    const { children, dot, className, onRemove, removeLabel } = props
    return (
      <span
        className={cn(
          'inline-flex min-h-9 items-center gap-2 rounded-[11px] border border-line-strong bg-hover pr-1 pl-3 text-[13px] text-fg-1',
          className,
        )}
      >
        {dot ? <Dot color={dot} /> : null}
        <span className="font-semibold">{children}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="hit-area grid size-7 cursor-pointer place-items-center rounded-tag text-fg-2 transition-colors duration-(--dur-hover) hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
        >
          <IconClose size={12} />
        </button>
      </span>
    )
  }

  const { children, dot, className, pressed, type = 'button', ...rest } = props as ToggleChipProps
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={cn(
        'hit-area inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-[13px] border border-line-field bg-field px-3.5 text-[13px] font-medium text-fg-2',
        'transition-[background-color,border-color,color] duration-(--dur-control) ease-glass hover:text-fg-1 focus-visible:shadow-focus',
        'aria-pressed:border-line-strong aria-pressed:bg-fill-active aria-pressed:font-semibold aria-pressed:text-fg-1',
        className,
      )}
      {...rest}
    >
      {dot ? <Dot color={dot} /> : null}
      {children}
    </button>
  )
}
