import { type ReactNode, useId } from 'react'

import { cn } from '@/lib/cn'

const TICKS = 60
const [CX, CY] = [180, 186]
/** Quanto da faixa azul aparece atrás do ponto. */
const TAIL = 0.16

const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** Um ponto do semicírculo: 0 é a ponta esquerda, 1 a direita. */
function point(at: number, radius: number) {
  const angle = Math.PI * (1 - at)
  return { x: CX + radius * Math.cos(angle), y: CY - radius * Math.sin(angle) }
}
const xy = (at: number, radius: number) => {
  const { x, y } = point(at, radius)
  return `${x.toFixed(1)} ${y.toFixed(1)}`
}

/**
 * Medidor de tracinhos: o que já foi (claro), o que está marcado (roxo) e a meta na ponta.
 * `value` e `planned` vão de 0 a 1; o número grande vai no meio, como filho.
 */
export function Gauge({
  value,
  planned = 0,
  marks,
  label,
  children,
  className,
}: {
  value: number
  planned?: number
  /** Rótulos ao longo do arco: [posição de 0 a 1, texto]. */
  marks: Array<[number, string]>
  /** O que o medidor diz, para o leitor de tela. */
  label: string
  children: ReactNode
  className?: string
}) {
  const id = useId()
  const now = clamp(value)
  const tail = Math.max(0, now - TAIL)
  const knob = point(now, 135)
  return (
    <div role="img" aria-label={label} className={cn('relative', className)}>
      <svg viewBox="0 8 360 202" aria-hidden="true" className="block h-auto w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" x2="1">
            <stop offset="0" className="[stop-color:var(--blue)]" stopOpacity="0" />
            <stop offset="1" className="[stop-color:var(--blue)]" stopOpacity=".7" />
          </linearGradient>
        </defs>
        {now > 0 ? (
          <path
            fill={`url(#${id})`}
            d={`M${xy(tail, 84)}L${xy(tail, 122)}A122 122 0 0 1 ${xy(now, 122)}L${xy(now, 84)}A84 84 0 0 0 ${xy(tail, 84)}Z`}
          />
        ) : null}
        {Array.from({ length: TICKS + 1 }, (_, i) => {
          const at = i / TICKS
          const [a, b] = [point(at, 124), point(at, 146)]
          const on = now > 0 && at <= now + 1e-6
          return (
            <line
              key={i}
              x1={a.x.toFixed(1)}
              y1={a.y.toFixed(1)}
              x2={b.x.toFixed(1)}
              y2={b.y.toFixed(1)}
              strokeWidth="2.6"
              strokeLinecap="round"
              className={
                on
                  ? 'stroke-tick-on'
                  : at > 0 && at <= clamp(planned) + 1e-6
                    ? 'stroke-planned'
                    : 'stroke-tick'
              }
            />
          )
        })}
        <circle cx={knob.x} cy={knob.y} r="9" strokeWidth="4" className="fill-fg-1 stroke-accent" />
        {marks.map(([at, text]) => {
          const { x, y } = at % 1 ? point(at, 164) : { x: point(at, 135).x, y: 201 }
          return (
            <text
              key={at}
              x={x.toFixed(1)}
              y={(y + 5).toFixed(1)}
              textAnchor="middle"
              className="fill-fg-3 text-[12px] font-medium tabular"
            >
              {text}
            </text>
          )
        })}
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-[8%] flex flex-col items-center gap-2 text-center"
      >
        {children}
      </div>
    </div>
  )
}
