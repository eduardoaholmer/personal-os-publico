import { type ReactNode, useId } from 'react'

import { MODULES } from '@/components/modules'

import { type Bolt, BOLTS } from '../tables'

export type BoltState = 'closed' | 'open' | 'out'

const TURN = 360 / BOLTS.length
const spin = (degrees: number) => `rotate(${degrees} 220 220)`

/**
 * A porta do cofre: um ferrolho por módulo, fechado quando tudo dele está na cópia. Tracejado é o que a
 * pessoa escolheu não levar. O desenho é enfeite: os números estão escritos ao lado.
 */
export function Vault({
  bolts,
  turned,
  children,
}: {
  bolts: Record<Bolt, BoltState>
  /** Quantos passos o volante já deu; doze é uma volta inteira. */
  turned: number
  /** O que fica no meio do volante. */
  children: ReactNode
}) {
  const id = useId()
  const [door, rim, metal] = [`${id}-door`, `${id}-rim`, `${id}-metal`]
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px] md:max-w-[430px]">
      <svg viewBox="0 0 440 440" aria-hidden="true" className="size-full overflow-visible">
        <defs>
          <radialGradient id={door} cx=".34" cy=".22" r="1">
            <stop offset="0" style={{ stopColor: 'var(--vault-door-1)' }} />
            <stop offset=".55" style={{ stopColor: 'var(--vault-door-2)' }} />
            <stop offset="1" style={{ stopColor: 'var(--vault-door-3)' }} />
          </radialGradient>
          <linearGradient id={rim} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--vault-rim-1)' }} />
            <stop offset=".4" style={{ stopColor: 'var(--vault-rim-2)' }} />
            <stop offset="1" style={{ stopColor: 'var(--vault-rim-3)' }} />
          </linearGradient>
          <linearGradient id={metal} x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--vault-bolt-1)' }} />
            <stop offset="1" style={{ stopColor: 'var(--vault-bolt-2)' }} />
          </linearGradient>
        </defs>
        <circle
          cx="220"
          cy="220"
          r="203"
          strokeWidth="30"
          style={{ fill: 'var(--vault-frame)', stroke: `url(#${rim})` }}
        />
        <circle
          cx="220"
          cy="220"
          r="187"
          fill="none"
          strokeWidth="3"
          style={{ stroke: 'var(--vault-gap)' }}
        />
        {BOLTS.map((bolt, i) => {
          const state = bolts[bolt]
          return (
            <g key={bolt} transform={spin(i * TURN)}>
              <rect x="201" y="6" width="38" height="28" rx="6" style={{ fill: 'var(--vault-socket)' }} />
              <rect
                x="205"
                y="10"
                width="30"
                height="62"
                rx="8"
                strokeDasharray={state === 'out' ? '4 4' : undefined}
                className="transition-transform duration-500 ease-glass"
                style={{
                  transform: `translateY(${state === 'closed' ? 0 : 34}px)`,
                  fill: state === 'closed' ? `url(#${metal})` : 'var(--vault-bolt-open)',
                  stroke: state === 'closed' ? 'none' : 'var(--vault-line)',
                }}
              />
            </g>
          )
        })}
        <circle
          cx="220"
          cy="220"
          r="163"
          strokeWidth="1.5"
          style={{ fill: `url(#${door})`, stroke: 'var(--vault-line)' }}
        />
        <circle
          cx="220"
          cy="220"
          r="120"
          fill="none"
          strokeWidth="1.5"
          style={{ stroke: 'var(--vault-line-soft)' }}
        />
        {BOLTS.map((bolt, i) => {
          const angle = ((i * TURN - 90) * Math.PI) / 180
          const { Icon } = MODULES[bolt]
          return (
            <Icon
              key={bolt}
              x={220 + 141 * Math.cos(angle) - 11}
              y={220 + 141 * Math.sin(angle) - 11}
              width={22}
              height={22}
              className={bolts[bolt] === 'closed' ? 'text-fg-1' : 'text-fg-3'}
            />
          )
        })}
        <g
          className="origin-[220px_220px] transition-transform duration-[1400ms] ease-glass"
          style={{ transform: `rotate(${turned * TURN}deg)` }}
        >
          <circle
            cx="220"
            cy="220"
            r="92"
            strokeWidth="9"
            style={{ fill: 'var(--vault-hub)', stroke: `url(#${rim})` }}
          />
          {[0, 120, 240].map((angle) => (
            <rect
              key={angle}
              x="211"
              y="98"
              width="18"
              height="32"
              rx="9"
              transform={spin(angle)}
              style={{ fill: `url(#${metal})` }}
            />
          ))}
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-[13px] text-fg-2">
        {children}
      </div>
    </div>
  )
}
