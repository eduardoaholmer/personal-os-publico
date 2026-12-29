import { type CSSProperties, useId } from 'react'

import { cn } from '@/lib/cn'

import { type PullLook } from '../code'

type Kind = 'ready' | 'late' | 'waiting'
const KIND: Record<PullLook['kind'], Kind> = {
  ready: 'ready',
  idle: 'ready',
  failed: 'late',
  running: 'waiting',
  plain: 'waiting',
  draft: 'waiting',
}
const LABEL: Record<Kind, [from: string, to: string, ink: string]> = {
  ready: ['var(--k7-ready-1)', 'var(--k7-ready-2)', 'var(--on-step)'],
  late: ['var(--k7-late-1)', 'var(--k7-late-2)', 'var(--k7-late-text)'],
  waiting: ['var(--k7-label-1)', 'var(--k7-label-2)', 'var(--text-1)'],
}

const fill = (color: string): CSSProperties => ({ fill: color })
const TEETH = [0, 60, 120, 180, 240, 300]
const SCREWS: [number, number][] = [
  [12, 12],
  [308, 12],
  [12, 194],
  [308, 194],
]

/** Um rolo: quanto mais fita nele, maior. A fita passa do primeiro para o segundo conforme os testes passam. */
function Reel({ at, share, spinning }: { at: number; share: number; spinning: boolean }) {
  const radius = Math.sqrt(169 + share * (39 * 39 - 169))
  return (
    <g>
      <circle cx={at} cy="112" r={radius} style={fill('var(--k7-reel)')} />
      <circle cx={at} cy="112" r={radius - 2.5} fill="none" style={{ stroke: 'var(--k7-rim-soft)' }} />
      <g className={cn(spinning && 'origin-center animate-reel [transform-box:fill-box]')}>
        <circle cx={at} cy="112" r="13" style={fill('var(--k7-hub)')} />
        <circle cx={at} cy="112" r="7.5" style={fill('var(--k7-window)')} />
        {TEETH.map((angle) => (
          <rect
            key={angle}
            x={at - 1.3}
            y="104"
            width="2.6"
            height="4"
            transform={`rotate(${angle} ${at} 112)`}
            style={fill('var(--k7-hub)')}
          />
        ))}
      </g>
    </g>
  )
}

/** Um PR esperando para entrar, como uma fita cassete. Só desenho: o estado vai escrito embaixo. */
export function Cassette({ number, title, look }: { number: number; title: string; look: PullLook }) {
  const id = useId()
  const [from, to, ink] = LABEL[KIND[look.kind]]
  const { passed, total } = look
  const share = total ? passed / total : 0
  const spinning = look.kind === 'running'
  return (
    <span className="relative block" style={{ filter: 'var(--k7-shadow)', color: ink }}>
      <svg viewBox="0 0 320 206" aria-hidden="true" className="block h-auto w-full">
        <defs>
          <linearGradient id={`${id}-caixa`} x1="0" y1="0" x2=".5" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--k7-shell-1)' }} />
            <stop offset=".4" style={{ stopColor: 'var(--k7-shell-2)' }} />
            <stop offset="1" style={{ stopColor: 'var(--k7-shell-3)' }} />
          </linearGradient>
          <linearGradient id={`${id}-etiqueta`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: from }} />
            <stop offset="1" style={{ stopColor: to }} />
          </linearGradient>
          <clipPath id={`${id}-janela`}>
            <rect x="68" y="86" width="184" height="52" rx="12" />
          </clipPath>
        </defs>
        <rect width="320" height="206" rx="15" fill={`url(#${id}-caixa)`} />
        <rect x="1" y="1" width="318" height="204" rx="14" fill="none" style={{ stroke: 'var(--k7-rim)' }} />
        {SCREWS.map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="4" style={fill('var(--code-hollow)')} />
            <path d={`M${x - 2.5} ${y}h5`} strokeWidth="1.2" style={{ stroke: 'var(--k7-screw)' }} />
          </g>
        ))}
        <rect x="22" y="16" width="276" height="134" rx="9" fill={`url(#${id}-etiqueta)`} />
        <path d="M34 76h252" stroke="currentColor" strokeOpacity=".22" />
        <rect x="68" y="86" width="184" height="52" rx="12" style={fill('var(--k7-window)')} />
        <g clipPath={`url(#${id}-janela)`}>
          <Reel at={100} share={1 - share} spinning={spinning} />
          <Reel at={220} share={share} spinning={spinning} />
          <path d="M72 88h176l-30 18H92z" style={fill('var(--hover)')} />
        </g>
        <rect
          x="68.5"
          y="86.5"
          width="183"
          height="51"
          rx="11.5"
          fill="none"
          style={{ stroke: 'var(--line-strong)' }}
        />
        {total ? (
          <text
            x="160"
            y="116.5"
            textAnchor="middle"
            fontSize="12.5"
            fontWeight="700"
            strokeWidth="4"
            paintOrder="stroke"
            className="font-display"
            style={{ fill: 'var(--k7-hub)', stroke: 'var(--k7-window)' }}
          >
            {passed} de {total}
          </text>
        ) : null}
        <path
          d="M66 206 80 164q1.500-4 6-4h148q4.500 0 6 4l14 42z"
          style={{ fill: 'var(--k7-foot)', stroke: 'var(--k7-rim-soft)' }}
        />
        <g style={fill('var(--k7-hole)')}>
          <circle cx="108" cy="187" r="7" />
          <circle cx="212" cy="187" r="7" />
          <rect x="131" y="182" width="10" height="10" rx="2.5" />
          <rect x="179" y="182" width="10" height="10" rx="2.5" />
        </g>
      </svg>
      <span className="absolute inset-x-[9.5%] top-[11.5%] flex h-[28%] gap-[9px] font-display text-[15.5px] leading-[1.22] font-semibold tracking-[-0.012em]">
        <span className="font-sans text-[13px] leading-[1.45] tracking-normal tabular opacity-[0.82]">
          <span className="sr-only">PR</span> {number}
        </span>{' '}
        <b className="line-clamp-2 self-start font-semibold wrap-anywhere">{title}</b>
      </span>
    </span>
  )
}
