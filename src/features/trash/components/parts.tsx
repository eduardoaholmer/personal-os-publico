import { useMemo } from 'react'

import { crumple } from '../ramp'

/** Papel amassado. O mesmo item tem sempre as mesmas dobras. */
export function PaperBall({ seed, turn }: { seed: string; turn: number }) {
  const facets = useMemo(() => crumple(seed), [seed])
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="size-full transition-transform duration-700 ease-glass"
      style={{ transform: `rotate(${turn}deg)` }}
    >
      {facets.map(({ d, light }, i) => {
        const fill = `color-mix(in srgb, var(--ball-tint) ${Math.round(light * 100)}%, var(--ball-shade))`
        return <path key={i} d={d} strokeWidth={0.8} style={{ fill, stroke: fill }} />
      })}
    </svg>
  )
}

/** As dobras da folha aberta. */
export const Creases = () => (
  <svg
    viewBox="0 0 350 260"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 -z-1 size-full"
    style={{ fill: 'var(--scrap-fold)' }}
  >
    <path d="M0 0H190L140 120 0 84Z" opacity=".07" />
    <path d="M190 0H350V96L236 140 140 120Z" opacity=".025" />
    <path d="M0 84 140 120 96 260H0Z" opacity=".02" />
    <path d="M350 96V260H210L236 140Z" opacity=".06" />
  </svg>
)
