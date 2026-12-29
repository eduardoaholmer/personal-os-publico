import { cn } from '@/lib/cn'

const RADIUS = 55
const LENGTH = 2 * Math.PI * RADIUS

/** O dia num círculo: as tarefas e os hábitos feitos, de todos os que hoje pede. */
export function Ring({ done, total, className }: { done: number; total: number; className?: string }) {
  const all = done >= total
  return (
    <div
      className={cn(
        'relative grid size-[88px] shrink-0 place-items-center md:size-[112px] xl:size-[132px]',
        className,
      )}
    >
      <svg
        viewBox="0 0 128 128"
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90 fill-none"
      >
        <circle cx="64" cy="64" r={RADIUS} strokeWidth="9" className="stroke-fg-1/10" />
        {done > 0 ? (
          <circle
            cx="64"
            cy="64"
            r={RADIUS}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - done / total)}
            className="stroke-link transition-[stroke-dashoffset] duration-(--dur-layout) ease-glass"
          />
        ) : null}
      </svg>
      <p className="m-0 text-center text-[12px] leading-tight text-fg-2 md:text-[13px]">
        <span
          className={cn(
            'block font-display leading-[1.15] font-semibold tracking-[-0.02em] text-fg-1 tabular',
            total > 9
              ? 'text-[15.5px] md:text-[19px] xl:text-[22px]'
              : 'text-[18px] md:text-[22px] xl:text-[26px]',
          )}
        >
          {done} de {total}
        </span>
        {all ? (
          <>
            <span className="text-success">✓</span> hoje
          </>
        ) : (
          'feitos hoje'
        )}
      </p>
    </div>
  )
}
