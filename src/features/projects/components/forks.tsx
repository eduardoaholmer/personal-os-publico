import { cn } from '@/lib/cn'

/** O sinal de uma decisão numa linha. Só desenho: o texto ao lado diz se está aberta. */
export const ForkGlyph = ({ open, className }: { open: boolean; className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 22"
    width="20"
    height="22"
    fill="none"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeDasharray={open ? '3 3' : undefined}
    className={cn('shrink-0', className)}
    style={{ stroke: open ? 'var(--violet-soft)' : 'var(--agenda-bar)' }}
  >
    <path d="M3 1v8c0 5 3 8 9 8h5" />
    <path d="M3 5c0 3 2 4 5 4h2" opacity=".5" />
  </svg>
)

/**
 * Os ramos que saem da pergunta e chegam a cada opção. `picked` engrossa o escolhido e apaga os outros.
 * No celular eles descem pela margem.
 */
export function Branches({
  rows,
  picked,
  size,
  gap,
  phone,
}: {
  rows: number
  picked: number | null
  size: number
  gap: number
  phone: boolean
}) {
  const height = rows * size + (rows - 1) * gap
  const at = (i: number) => i * (size + gap) + size / 2
  const path = (i: number) =>
    phone
      ? `M20 -8V${at(i) - 16}Q20 ${at(i)} 98 ${at(i)}`
      : `M0 ${height / 2}C52 ${height / 2} 44 ${at(i)} 98 ${at(i)}`
  // O escolhido por último: fica por cima.
  const order = Array.from({ length: rows }, (_, i) => i).sort(
    (a, b) => Number(a === picked) - Number(b === picked),
  )
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      fill="none"
      className="w-full overflow-visible"
      style={{ height }}
    >
      {order.map((i) => (
        <path
          key={i}
          d={path(i)}
          vectorEffect="non-scaling-stroke"
          strokeWidth={picked === i ? 4 : picked === null ? 2 : 1.5}
          strokeDasharray={picked === i ? undefined : '5 5'}
          className="transition-[stroke]"
          style={{
            stroke:
              picked === i ? 'var(--blue-soft)' : picked === null ? 'var(--branch)' : 'var(--branch-off)',
            filter: picked === i ? 'drop-shadow(var(--glow-led-cool))' : undefined,
          }}
        />
      ))}
    </svg>
  )
}

/** A decisão tomada em miniatura: o caminho que foi e os que ficaram. */
export function MiniFork({
  options,
  choice,
  phone,
}: {
  options: string[]
  choice: string | null
  phone: boolean
}) {
  const n = options.length
  const height = Math.max(34, n * 18)
  const x = phone ? 0.5 : 1
  const at = (i: number) => (n === 1 ? height / 2 : 5 + (i * (height - 10)) / (n - 1))
  const order = options
    .map((_, i) => i)
    .sort((a, b) => Number(options[a] === choice) - Number(options[b] === choice))
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${72 * x} ${height}`}
      width={72 * x}
      height={height}
      fill="none"
      className="overflow-visible max-md:mt-1"
    >
      {order.map((i) => {
        const chosen = options[i] === choice
        const color = chosen ? 'var(--agenda-bar)' : 'var(--branch-off)'
        return (
          <g key={i}>
            <path
              d={`M2 ${height / 2}C${34 * x} ${height / 2} ${30 * x} ${at(i)} ${(chosen ? 64 : 46) * x} ${at(i)}`}
              strokeWidth={chosen ? 3.4 : 1.6}
              style={{ stroke: color }}
            />
            <circle
              cx={(chosen ? 65 : 48) * x}
              cy={at(i)}
              r={chosen ? 5 : 2.6}
              style={{ fill: chosen ? 'var(--led-cool)' : color }}
            />
          </g>
        )
      })}
    </svg>
  )
}
