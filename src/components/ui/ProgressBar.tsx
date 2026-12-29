import { cn } from '@/lib/cn'

export type ProgressBarProps = {
  /** De 0 a 100. Valores fora da faixa são limitados. */
  value: number
  /** Nome acessível, como "Progresso do projeto". */
  label: string
  size?: 'sm' | 'md'
  /** `accent`: azul → roxo. `cool`: ciano → azul (primeiro acesso). */
  tone?: 'accent' | 'cool'
  /** Brilho no preenchimento. Padrão: só no tamanho `md`. */
  glow?: boolean
  className?: string
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

export function ProgressBar({
  value,
  label,
  size = 'md',
  tone = 'accent',
  glow,
  className,
}: ProgressBarProps) {
  const percent = clampPercent(value)
  const showGlow = glow ?? size === 'md'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      // Sem largura própria: ocupa a linha em bloco ou coluna flex; numa linha flex, passe a largura.
      className={cn('relative rounded-full bg-track', size === 'sm' ? 'h-1' : 'h-1.5', className)}
    >
      <div
        className={cn(
          'absolute inset-y-0 left-0 rounded-full bg-linear-to-r transition-[width] duration-(--dur-control) ease-glass',
          tone === 'cool' ? 'from-cyan to-accent' : 'from-accent to-violet',
          showGlow && 'shadow-progress',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
