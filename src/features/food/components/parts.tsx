import { type ReactNode } from 'react'

import { IconCheck } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type MealIcon } from '../types'
import { MEAL_ICONS } from './meal-icons'

/** O fundo de um painel: folha que sobe de baixo no celular, coluna à direita no computador. */
export const SHEET =
  'flex min-h-0 w-full flex-1 flex-col gap-[18px] overflow-y-auto overscroll-contain rounded-t-[26px] px-[18px] pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] glass-strong *:shrink-0 md:rounded-widget md:p-[26px]'
/** Uma linha que se toca, dentro de um cartão: o destaque sai um pouco da margem. */
export const TAP =
  'cursor-pointer border-0 bg-transparent text-left text-fg-1 transition-colors duration-(--dur-hover) ease-glass hover:bg-hover focus-visible:shadow-focus!'

export function MealGlyph({ icon, size }: { icon: MealIcon; size?: number }) {
  const { Icon } = MEAL_ICONS[icon]
  return <Icon size={size} />
}

/** Número grande com a unidade menor e apagada ao lado. */
export const Big = ({
  children,
  of,
  size = 32,
  className,
}: {
  children: ReactNode
  of?: ReactNode
  size?: number
  className?: string
}) => (
  <span
    className={cn(
      'inline-flex items-baseline font-display leading-none font-semibold tracking-[-0.035em] whitespace-nowrap tabular',
      className,
    )}
    style={{ fontSize: size }}
  >
    {children}
    {of ? (
      <span className="ml-[0.45em] text-[0.56em] font-medium tracking-normal text-fg-3">{of}</span>
    ) : null}
  </span>
)

export const Dot = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', className)} />
)

/** A bolinha de marcar. O controle é a linha inteira em volta dela. */
export const Tick = ({ on, size = 22 }: { on: boolean; size?: number }) => (
  <span
    aria-hidden="true"
    className={cn(
      'grid shrink-0 place-items-center rounded-full border',
      on ? 'border-transparent bg-success/85 text-on-light' : 'border-line-strong bg-field',
    )}
    style={{ width: size, height: size }}
  >
    {on ? <IconCheck size={size * 0.58} /> : null}
  </span>
)

/** Botão em forma de etiqueta, para escolhas curtas. */
export function Pill({
  on,
  className,
  children,
  ...props
}: {
  on?: boolean
  className?: string
  children: ReactNode
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3.5 text-[13px] font-medium',
        'transition-colors duration-(--dur-hover) ease-glass focus-visible:shadow-focus',
        on ? 'border-accent bg-accent/16 text-fg-1' : 'border-line-field bg-field text-fg-2 hover:text-fg-1',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export const TextButton = ({
  className,
  children,
  ...props
}: { className?: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    className={cn(
      'hit-area cursor-pointer border-0 bg-transparent p-0 text-caption font-semibold whitespace-nowrap text-link hover:underline focus-visible:shadow-focus',
      className,
    )}
    {...props}
  >
    {children}
  </button>
)

/** Menos e mais, com o valor escrito no meio. */
export function Stepper({
  label,
  value,
  text,
  onLess,
  onMore,
}: {
  label: string
  value: number
  text: string
  onLess: () => void
  onMore: () => void
}) {
  const button =
    'grid size-11 cursor-pointer place-items-center rounded-control border-0 bg-transparent p-0 text-[17px] text-fg-2 hover:text-fg-1 focus-visible:shadow-focus'
  return (
    <span className="flex items-center rounded-control border border-line-field bg-field">
      <button type="button" aria-label={`Menos ${label}`} onClick={onLess} className={button}>
        −
      </button>
      <span
        aria-live="polite"
        data-value={value}
        className="min-w-[72px] text-center text-ui font-semibold tabular"
      >
        {text}
      </span>
      <button type="button" aria-label={`Mais ${label}`} onClick={onMore} className={button}>
        +
      </button>
    </span>
  )
}

/** Uma ideia pronta, para tocar em vez de escrever. */
export const Idea = ({ children, onPick }: { children: string; onPick: () => void }) => (
  <button
    type="button"
    onClick={onPick}
    className="min-h-11 cursor-pointer rounded-full border-0 bg-fill px-4 text-[13.5px] text-fg-2 inset-ring inset-ring-line hover:bg-fill-active hover:text-fg-1 focus-visible:shadow-focus!"
  >
    {children}
  </button>
)

/**
 * A régua do dia: aceso o que já foi comido, apagado o que o plano traz e, mais claro ainda, o que uma
 * sugestão traria. O risco é a meta. O número está sempre escrito ao lado.
 */
export function Meter({
  done,
  plan,
  offer = plan,
  goal,
  full,
  className,
}: {
  done: number
  plan: number
  offer?: number
  goal: number | null
  /** Quanto vale a régua inteira. */
  full: number
  className?: string
}) {
  const part = (n: number) => `${full > 0 ? Math.min(100, (n / full) * 100).toFixed(1) : 0}%`
  const bar = 'absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-glass'
  return (
    <span aria-hidden="true" className={cn('relative block h-1.5 rounded-full bg-track', className)}>
      {offer > plan ? <span className={cn(bar, 'bg-meter-offer')} style={{ width: part(offer) }} /> : null}
      <span className={cn(bar, 'bg-meter-plan')} style={{ width: part(plan) }} />
      <span className={cn(bar, 'meter-done')} style={{ width: part(done) }} />
      {goal ? (
        <span
          className="absolute -inset-y-[3px] -ml-px w-0.5 rounded-full bg-meter-goal"
          style={{ left: part(goal) }}
        />
      ) : null}
    </span>
  )
}
