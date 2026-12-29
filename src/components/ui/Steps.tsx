import { cn } from '@/lib/cn'

/** Um pedaço de verdade: uma aula, um módulo, um treino. `value` de 0 a 1. */
export type Step = { value: number; weight?: number; now?: boolean }

/** Acima disto os traços ficam finos demais para contar: vira uma barra só. */
const MAX_STEPS = 24

/** Barra em segmentos. Só desenho: a contagem precisa estar escrita ao lado. */
export function Steps({
  steps,
  size = 'md',
  className,
}: {
  steps: Step[]
  size?: 'sm' | 'md'
  className?: string
}) {
  const total = steps.reduce((sum, step) => sum + (step.weight ?? 1), 0)
  const done = steps.reduce((sum, step) => sum + step.value * (step.weight ?? 1), 0)
  const shown = steps.length > MAX_STEPS ? [{ value: total ? done / total : 0 } as Step] : steps
  return (
    <div aria-hidden="true" className={cn('flex gap-[5px]', className)}>
      {shown.map((step, i) => (
        <span
          key={i}
          style={{ flexGrow: step.weight ?? 1 }}
          className={cn(
            'relative min-w-0 basis-0 overflow-hidden rounded-full',
            size === 'md' ? 'h-3' : 'h-2',
            step.now ? 'bg-lume-dim inset-ring inset-ring-lume' : 'bg-fg-1/12',
          )}
        >
          <span
            style={{ width: `${Math.min(1, Math.max(0, step.value)) * 100}%` }}
            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-(--dur-layout) ease-glass step"
          />
        </span>
      ))}
    </div>
  )
}
