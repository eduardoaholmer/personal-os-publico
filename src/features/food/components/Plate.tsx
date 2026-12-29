import { cn } from '@/lib/cn'

import { labelAt, type Slice, slicePath } from '../plate'
import { type PlateLook } from '../readiness'
import { type Group } from '../types'
import { GROUP_ORDER, GROUPS } from './groups'

type Stop = [offset: number, color: string]
/** A luz vem do alto, à esquerda, e é a mesma em todos os pratos. */
const LIGHTS: Array<{ id: string; cx: number; cy: number; r: number; stops: Stop[] }> = [
  ...GROUP_ORDER.map((group) => ({
    id: `food-${group}`,
    cx: 38,
    cy: 30,
    r: 58,
    stops: [
      [0, `var(--food-${group}-1)`],
      [1, `var(--food-${group}-2)`],
    ] as Stop[],
  })),
  {
    id: 'dish',
    cx: 32,
    cy: 20,
    r: 86,
    stops: [
      [0, 'var(--dish-1)'],
      [0.42, 'var(--dish-2)'],
      [1, 'var(--dish-3)'],
    ],
  },
  {
    id: 'dish-well',
    cx: 50,
    cy: 62,
    r: 52,
    stops: [
      [0, 'var(--dish-well-1)'],
      [1, 'var(--dish-well-2)'],
    ],
  },
  {
    id: 'dish-clean',
    cx: 32,
    cy: 20,
    r: 90,
    stops: [
      [0, 'var(--dish-clean-1)'],
      [0.45, 'var(--dish-clean-2)'],
      [1, 'var(--dish-clean-3)'],
    ],
  },
  {
    id: 'dish-clean-well',
    cx: 50,
    cy: 66,
    r: 52,
    stops: [
      [0, 'var(--dish-clean-well-1)'],
      [1, 'var(--dish-clean-well-2)'],
    ],
  },
  {
    id: 'dish-lid',
    cx: 34,
    cy: 24,
    r: 74,
    stops: [
      [0, 'var(--dish-lid-1)'],
      [0.4, 'var(--dish-lid-2)'],
      [1, 'var(--dish-lid-3)'],
    ],
  },
]

/** As cores e as texturas dos pratos. Uma vez por tela: todos os pratos usam as mesmas. */
export const PlateDefs = () => (
  <svg aria-hidden="true" focusable="false" className="pointer-events-none absolute size-0">
    <defs>
      {LIGHTS.map(({ id, stops, ...at }) => (
        <radialGradient key={id} id={id} gradientUnits="userSpaceOnUse" {...at}>
          {stops.map(([offset, color]) => (
            <stop key={offset} offset={offset} style={{ stopColor: color }} />
          ))}
        </radialGradient>
      ))}
      <pattern
        id="food-grain-fill"
        width="7"
        height="7"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(24)"
        className="fill-[var(--food-seed)]"
      >
        <ellipse cx="1.8" cy="1.8" rx="1.1" ry=".5" />
        <ellipse cx="5.2" cy="5.2" rx=".5" ry="1.1" />
      </pattern>
      <pattern
        id="food-meat-fill"
        width="7"
        height="7"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(38)"
      >
        <path d="M0 3.5h7" className="stroke-[var(--food-grill)]" />
      </pattern>
      <pattern id="food-veg-fill" width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M1 7q3-6 7-6M4 9q2-4 5-5" strokeWidth=".7" className="fill-none stroke-[var(--food-leaf)]" />
      </pattern>
    </defs>
  </svg>
)

const RING = 36.5
const AROUND = 2 * Math.PI * RING

/** O que sobra depois de comer: um arco de cada cor na beira do prato limpo. */
const Trace = ({ slice }: { slice: Slice }) => (
  <circle
    cx="50"
    cy="50"
    r={RING}
    fill="none"
    strokeWidth="3"
    opacity=".9"
    strokeDasharray={`${Math.max(0.1, ((slice.to - slice.from) / 360) * AROUND - 3).toFixed(1)} ${AROUND.toFixed(1)}`}
    transform={`rotate(${(slice.from - 90 + 2.4).toFixed(1)} 50 50)`}
    style={{ stroke: `var(--food-${slice.group})` }}
  />
)

function Food({ slice, big, index }: { slice: Slice; big: boolean; index: number }) {
  if (slice.missing)
    return (
      <path
        d={big ? slicePath(slice, 37.4, 1.5) : slicePath(slice, 36.6, 2.7)}
        strokeWidth={big ? 1.3 : 2.4}
        strokeDasharray={big ? '3.2 2.6' : undefined}
        strokeLinejoin="round"
        className="fill-[var(--dish-hole-fill)] stroke-[var(--dish-hole)]"
      />
    )
  const path = big ? slicePath(slice, 36, 2.9) : slicePath(slice, 35.6, 3.7)
  const light = `url(#food-${slice.group})`
  return (
    <g
      className="origin-center [transform-box:view-box] in-data-eating:animate-bite"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <path d={path} fill={light} stroke={light} strokeWidth="4" strokeLinejoin="round" />
      {big && slice.group !== 'other' ? <path d={path} fill={`url(#food-${slice.group}-fill)`} /> : null}
    </g>
  )
}

const Cloche = () => (
  <>
    <circle cx="50" cy="50" r="38" fill="url(#dish-lid)" />
    <circle cx="50" cy="50" r="25" fill="none" strokeWidth="1.2" className="stroke-[var(--dish-lid-line)]" />
    <circle
      cx="50"
      cy="50"
      r="7"
      strokeWidth="1.4"
      className="fill-[var(--dish-lid-1)] stroke-[var(--dish-lid-line)]"
    />
  </>
)

export type PlateProps = {
  look: PlateLook
  /** Grande: com o nome e a textura de cada ingrediente. */
  big?: boolean
  /** A refeição de agora. */
  now?: boolean
  /** Uma sugestão, que ainda não está no plano. */
  offer?: boolean
  /** O ingrediente sob o cursor: os outros apagam. */
  lit?: string | null
  /** O que acabou de chegar em casa entra no prato. Com `all`, toda fatia nova entra (o prato que se escreve). */
  fresh?: string | null
  all?: boolean
  eating?: boolean
  className?: string
}

/** Um prato visto de cima. É sempre enfeite: o que ele diz está escrito ao lado. */
export function Plate({ look, big = false, now, offer, lit, fresh, all, eating, className }: PlateProps) {
  const { kind, slices } = look
  const clean = kind === 'clean'
  const line = now ? 'stroke-lume' : null
  const focused = Boolean(lit && slices.some((s) => s.key === lit))
  const svg = {
    viewBox: '0 0 100 100',
    'aria-hidden': true,
    focusable: false,
    className: cn('block h-auto w-full overflow-visible', now && 'dish-glow', className),
  }

  if (kind === 'none')
    return (
      <svg {...svg}>
        <circle cx="50" cy="50" r="45" fill="none" strokeWidth="1.6" className="stroke-line" />
      </svg>
    )
  if (kind === 'empty')
    return (
      <svg {...svg}>
        <circle
          cx="50"
          cy="50"
          r="45"
          strokeWidth={big ? 1 : 1.8}
          strokeDasharray={big ? '3 2.6' : '5 4.4'}
          className={cn('fill-[var(--dish-hole-fill)]', line ?? 'stroke-[var(--dish-empty)]')}
        />
        <path
          d={big ? 'M50 41v18M41 50h18' : 'M50 39v22M39 50h22'}
          strokeWidth={big ? 2 : 4}
          strokeLinecap="round"
          className={line ?? 'stroke-link'}
        />
      </svg>
    )
  return (
    <svg {...svg} data-eating={eating ? '' : undefined}>
      {offer ? (
        <circle
          cx="50"
          cy="50"
          r="48"
          strokeWidth="1.8"
          strokeDasharray="5 4.4"
          className="fill-[var(--dish-offer-fill)] stroke-[var(--dish-offer)]"
        />
      ) : (
        <>
          <circle
            cx="50"
            cy="50"
            r="48"
            fill={clean ? 'url(#dish-clean)' : 'url(#dish)'}
            strokeWidth={now ? (big ? 1.2 : 2.6) : 0.8}
            className={line ?? (clean ? 'stroke-[var(--dish-clean-1)]' : 'stroke-[var(--dish-line)]')}
          />
          <circle
            cx="50"
            cy="50"
            r="40.5"
            fill={clean ? 'url(#dish-clean-well)' : 'url(#dish-well)'}
            className={clean ? 'stroke-[var(--dish-clean-shade)]' : 'stroke-[var(--dish-shade)]'}
          />
          <path
            d="M13.5 25.5A44.2 44.2 0 0 1 40 7"
            fill="none"
            strokeWidth="1.5"
            strokeLinecap="round"
            className={clean ? 'stroke-[var(--dish-clean-1)]' : 'stroke-[var(--dish-shine)]'}
          />
        </>
      )}
      {kind === 'covered' ? <Cloche /> : null}
      {clean ? slices.map((slice) => <Trace key={slice.key} slice={slice} />) : null}
      {kind === 'full' ? (
        <g opacity={offer ? 0.5 : undefined}>
          {slices.map((slice, index) => (
            <g
              // Trocar a chave quando o ingrediente chega faz a fatia entrar de novo. No prato que se escreve,
              // o nome muda a cada letra: vale a posição.
              key={all ? index : `${slice.key}:${slice.missing}`}
              className={cn(
                'origin-center transition-[transform,opacity] duration-(--dur-panel) ease-glass [transform-box:view-box]',
                !slice.missing && (all || fresh === slice.key) && 'animate-serve',
                focused && (slice.key === lit ? 'scale-105' : 'opacity-30'),
              )}
            >
              <Food slice={slice} big={big} index={index} />
            </g>
          ))}
          {big ? slices.map((slice) => <Name key={slice.key} slice={slice} dim={focused} />) : null}
        </g>
      ) : null}
    </svg>
  )
}

function Name({ slice, dim }: { slice: Slice; dim: boolean }) {
  const at = labelAt(slice)
  if (!at) return null
  return (
    <text
      x={at.x.toFixed(1)}
      y={at.y.toFixed(1)}
      fontSize="5.2"
      textAnchor="middle"
      strokeWidth="1.5"
      strokeLinejoin="round"
      opacity={dim ? 0.4 : undefined}
      className={cn(
        'pointer-events-none stroke-[var(--food-name)] font-semibold transition-opacity [paint-order:stroke] in-data-eating:opacity-0',
        slice.missing ? 'fill-fg-2' : 'fill-fg-1',
      )}
    >
      {slice.label}
    </text>
  )
}

/** O prato no tamanho certo dentro de um quadrado fixo: a lista não dança quando a conta muda. */
export function PlateSlot({ className, ...props }: PlateProps) {
  return (
    <span className={cn('grid shrink-0 place-items-center', className)}>
      <span className="block" style={{ width: `${Math.round(props.look.scale * 100)}%` }}>
        <Plate {...props} />
      </span>
    </span>
  )
}

/** Quais cores estão no prato e o que cada uma quer dizer. */
export function Legend({ slices, className }: { slices: Slice[]; className?: string }) {
  const used = GROUP_ORDER.filter((group: Group) => slices.some((s) => s.group === group))
  if (!used.length) return null
  return (
    <ul
      className={cn(
        'm-0 grid list-none grid-cols-[auto_auto] gap-x-3 gap-y-1 p-0 text-[12.5px] leading-[1.4] whitespace-nowrap text-fg-2 md:gap-x-[18px]',
        className,
      )}
    >
      {used.map((group) => (
        <li key={group} className="inline-flex items-center gap-[7px]">
          <i aria-hidden="true" className={cn('size-[9px] shrink-0 rounded-full', GROUPS[group].dot)} />
          {GROUPS[group].name}
        </li>
      ))}
    </ul>
  )
}
