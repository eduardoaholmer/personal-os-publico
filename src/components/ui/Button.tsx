import { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type Ref } from 'react'

import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'glass' | 'outline' | 'text' | 'danger'
export type ButtonSize = 'md' | 'sm'

type BaseProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>
  size?: ButtonSize
}

/** Botão com texto. */
type TextButtonProps = BaseProps & { variant?: ButtonVariant }

/** Botão só com ícone: o nome acessível é obrigatório. */
type IconButtonProps = BaseProps & { variant: 'icon'; 'aria-label': string }

export type ButtonProps = TextButtonProps | IconButtonProps

const base =
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full whitespace-nowrap select-none ' +
  'transition-[background-color,border-color,color,box-shadow,filter] duration-(--dur-hover) ease-glass ' +
  'focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-50'

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-[46px] px-[18px] text-[14px]',
  sm: 'min-h-11 px-3.5 text-[13px]',
}

const variants: Record<ButtonVariant | 'icon', string> = {
  primary: 'btn-pill border-0 font-semibold hover:brightness-[1.06] active:brightness-95',
  glass: 'glass font-medium text-fg-1 hover:border-line-strong active:brightness-90',
  outline:
    'border border-line-strong bg-transparent font-medium text-fg-1 hover:bg-hover active:bg-fill-strong',
  text: 'border-0 bg-transparent font-medium text-link hover:bg-hover active:bg-fill-strong',
  danger:
    'border border-danger/40 bg-danger/10 font-medium text-danger-soft hover:bg-danger/15 active:bg-danger/20',
  icon: 'glass p-0 text-fg-1 hover:border-line-strong active:brightness-90',
}

const iconSizes: Record<ButtonSize, string> = {
  md: 'size-[46px]',
  sm: 'size-11',
}

/** A ação que não disputa atenção: só o texto, com o alvo de toque inteiro. */
export const quietButton =
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-item border-0 bg-transparent px-2 text-[13.5px] font-medium text-link no-underline hover:bg-hover focus-visible:shadow-focus'

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const isIcon = variant === 'icon'
  return (
    <button
      type={type}
      className={cn(base, isIcon ? iconSizes[size] : sizes[size], variants[variant], className)}
      {...props}
    />
  )
}

/** Endereço de fora do app com a cara de um botão. Abre em outra aba, sem contar de onde veio. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string
  variant?: ButtonVariant
  size?: ButtonSize
  ref?: Ref<HTMLAnchorElement>
}) {
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      className={cn(base, 'no-underline', sizes[size], variants[variant], className)}
      {...props}
    >
      {children}
    </a>
  )
}
