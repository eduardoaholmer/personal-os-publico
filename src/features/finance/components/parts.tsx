import { type ButtonHTMLAttributes, type ReactNode } from 'react'

import { Button, IconClose } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type MoneyFormat } from '../hooks'
import { categoryIcon } from './category-icons'

/** O fundo de um painel: folha que sobe de baixo no celular, coluna à direita no computador. */
export const SHEET =
  'flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[26px] px-[18px] pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] glass-strong *:shrink-0 md:rounded-widget md:p-[26px]'
/** Uma linha que se toca, dentro de um cartão. */
export const TAP =
  'cursor-pointer border-0 bg-transparent text-left text-fg-1 transition-colors duration-(--dur-hover) ease-glass hover:bg-hover focus-visible:shadow-focus!'

export const SheetTop = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <div className="-mt-1.5 -mr-1.5 flex items-center gap-3">
    <h2 className="m-0 min-w-0 flex-1 font-display text-[20px] leading-tight font-semibold tracking-[-0.02em] break-words">
      {children}
    </h2>
    <Button variant="icon" size="sm" aria-label="Fechar" onClick={onClose}>
      <IconClose />
    </Button>
  </div>
)

export const TextButton = ({
  className,
  children,
  ...props
}: { className?: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    className={cn(
      'inline-flex min-h-11 min-w-11 cursor-pointer items-center border-0 bg-transparent p-0 text-[13.5px] font-medium whitespace-nowrap text-link hover:underline focus-visible:rounded-tag focus-visible:shadow-focus',
      className,
    )}
    {...props}
  >
    {children}
  </button>
)

/** O alto de um cartão. No celular, o apoio desce para a linha de baixo. */
export const PaneTop = ({
  title,
  side,
  children,
}: {
  title: string
  side?: ReactNode
  children?: ReactNode
}) => (
  <div className="-my-2 flex min-h-11 flex-wrap items-center gap-x-2.5">
    <h2 className="m-0 font-display text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
    {side ? (
      <span className="text-[13px] leading-[1.45] text-fg-3 max-md:order-3 max-md:-mt-2 max-md:basis-full">
        {side}
      </span>
    ) : null}
    {children ? <span className="ml-auto flex items-center">{children}</span> : null}
  </div>
)

/** Número grande: cifrão e centavos menores e apagados, para o olho cair no valor. */
export function Money({ cents, money, size = 34 }: { cents: number; money: MoneyFormat; size?: number }) {
  const [whole, decimals] = money.plain(cents).split(',')
  return (
    <span
      className="inline-flex items-baseline font-display leading-none font-semibold tracking-[-0.035em] whitespace-nowrap tabular"
      style={{ fontSize: size }}
    >
      {cents < 0 ? <span className="mr-[0.12em] text-[0.8em]">−</span> : null}
      <span className="mr-[0.18em] text-[0.72em] font-medium text-fg-3">R$</span>
      {whole}
      {decimals ? (
        <span className="text-[0.46em] font-medium tracking-normal text-fg-3">,{decimals}</span>
      ) : null}
    </span>
  )
}

export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  const { Icon } = categoryIcon(icon)
  return (
    <span
      aria-hidden="true"
      className={cn('grid size-9 shrink-0 place-items-center rounded-item bg-accent/12 text-link', className)}
    >
      <Icon />
    </span>
  )
}
