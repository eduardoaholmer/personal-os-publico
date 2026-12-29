import { type CSSProperties, type ReactNode, useSyncExternalStore } from 'react'

import { type Space } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { drawsFrom, seedOf } from '@/lib/draws'

import { fitTitle, isFontReady, type Tones, tonesOf, watchFont } from '../cover'
import { mediumIn } from '../pile'
import { type SavedLink } from '../types'

const SIZES = {
  shelf: {
    read: 'w-[min(100%,148px)]',
    watch: 'w-[min(100%,162px)]',
    listen: 'w-[min(82%,130px)] -translate-x-[9%]',
  },
  small: { read: 'w-[92px]', watch: 'm-[5px] w-[126px]', listen: 'mr-5 w-[88px]' },
  big: {
    read: 'w-[180px] cover-turned md:w-[226px]',
    watch: 'w-[262px] md:w-[300px]',
    listen: 'w-[180px] md:w-[222px]',
  },
}

/** A capa de um link: revista para ler, tela para ver, disco para ouvir. */
export function Cover({
  link,
  space,
  size = 'shelf',
  heading,
  hidden,
  className,
  children,
}: {
  link: SavedLink
  space: Space | undefined
  size?: keyof typeof SIZES
  /** O id do título, quando a capa é o título de onde está. */
  heading?: string
  /** O título já está escrito ao lado. */
  hidden?: boolean
  className?: string
  children?: ReactNode
}) {
  const ready = useSyncExternalStore(watchFont, isFontReady)
  const medium = mediumIn(link)
  const color = space?.color ?? 'blue'
  const tones = tonesOf(link.id, color)
  const fit = fitTitle(link.title, medium, ready)
  const Title = heading ? 'h2' : 'span'
  return (
    <span
      data-cover={medium}
      aria-hidden={hidden || undefined}
      style={
        {
          '--ground': tones.ground,
          '--ink': tones.ink,
          '--title': `${fit.size}cqw`,
          '--lines': fit.lines,
        } as CSSProperties
      }
      className={cn(
        '@container relative block cover text-left',
        medium === 'read' ? 'cover-read' : medium === 'watch' ? 'cover-watch' : 'isolate cover-listen',
        size === 'big' && 'cover-big',
        SIZES[size][medium],
        className,
      )}
    >
      {medium === 'listen' ? (
        <>
          <Disc label={`var(--cover-${color}-1)`} />
          <span className="absolute inset-0 rounded-[2px] cover-sleeve" />
        </>
      ) : null}
      <Pattern seed={seedOf(link.id)} medium={medium} tones={tones} />
      <Title id={heading} className="cover-title m-0">
        {link.title}
      </Title>
      {children}
    </span>
  )
}

const art = 'absolute inset-0 size-full rounded-[inherit]'
const fixed = (n: number) => Number(n.toFixed(1))

/** O padrão de cada capa: sete para revistas, um para telas e um para discos. */
function Pattern({ seed, medium, tones }: { seed: number; medium: string; tones: Tones }) {
  const draw = drawsFrom(seed)
  const { first, second, third } = tones
  const trio = [first, second, third] as [string, string, string]
  const of = (i: number) => trio[i % 3]

  if (medium === 'watch') {
    const x = fixed(34 + draw() * 92)
    return (
      <svg viewBox="0 0 160 112" preserveAspectRatio="none" aria-hidden="true" className={art}>
        <circle cx={x} cy="60" r="78" fill={second} fillOpacity=".6" />
        <circle cx={x} cy="60" r="60" fill={first} />
        <circle cx={x} cy="60" r="42" fill={third} />
        <path
          d={`M${x - 11} 21v32l27-16z`}
          fill={third === 'var(--cover-ink)' ? 'var(--cover-ice)' : 'var(--cover-ink)'}
        />
        <path d="M0 60h160v52H0z" fill="var(--cover-ink)" />
      </svg>
    )
  }
  if (medium === 'listen') {
    const step = 0.5 + draw() * 0.16
    const shift = seed % 23
    return (
      <svg viewBox="0 0 150 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={art}>
        {Array.from({ length: 13 }, (_, i) => {
          const height = fixed(14 + Math.abs(Math.sin(i * step + shift)) * 50)
          return (
            <rect
              key={i}
              x={fixed(10 + i * 10.2)}
              y={fixed(136 - height)}
              width="6"
              height={height}
              rx="3"
              fill={i % 4 === seed % 4 ? third : i % 2 ? first : second}
            />
          )
        })}
      </svg>
    )
  }

  const shapes: ReactNode[] = []
  const kind = (seed >>> 5) % 7
  if (kind === 0) {
    const x = fixed(45 + draw() * 60)
    shapes.push(
      <circle key="a" cx={x} cy="158" r="58" fill={first} />,
      <path key="b" d={`M${x - 58} 158a58 58 0 0 0 116 0z`} fill={second} />,
      <circle key="c" cx={fixed(150 - x * 0.7)} cy="112" r="11" fill={third} />,
    )
  } else if (kind === 1) {
    for (let i = 0; i < 7; i += 1) {
      const height = fixed(22 + (i + draw()) * 11.5)
      shapes.push(
        <rect
          key={i}
          x={fixed((i * 150) / 7)}
          y={200 - height}
          width="21.9"
          height={height}
          fill={of(i + (seed % 3))}
        />,
      )
    }
  } else if (kind === 2) {
    const side = 37.5
    for (let row = 0; row < 3; row += 1)
      for (let col = 0; col < 4; col += 1) {
        const [x, y] = [col * side, 87.5 + row * side]
        const quarter = [
          `M${x} ${y}h${side}a${side} ${side} 0 0 1-${side} ${side}z`,
          `M${x + side} ${y}v${side}a${side} ${side} 0 0 1-${side}-${side}z`,
          `M${x + side} ${y + side}h-${side}a${side} ${side} 0 0 1 ${side}-${side}z`,
          `M${x} ${y + side}v-${side}a${side} ${side} 0 0 1 ${side} ${side}z`,
        ][Math.floor(draw() * 4)]
        const odd = (row + col) % 2
        shapes.push(
          <rect
            key={`${row}${col}`}
            x={x}
            y={y}
            width={side + 0.3}
            height={side + 0.3}
            fill={odd ? first : second}
          />,
          <path key={`${row}${col}q`} d={quarter} fill={(row + col) % 3 ? third : odd ? second : first} />,
        )
      }
  } else if (kind === 3) {
    for (let i = 6; i > 0; i -= 1)
      shapes.push(<circle key={i} cx={seed % 2 ? 150 : 0} cy="200" r={i * 17.5} fill={of(i)} />)
  } else if (kind === 4) {
    for (let row = 0; row < 8; row += 1)
      for (let col = 0; col < 10; col += 1)
        shapes.push(
          <circle
            key={`${row}${col}`}
            cx={7.5 + col * 15}
            cy={fixed(92 + row * 14.6)}
            r={fixed(Math.max(0.3, 0.8 + row * 0.92 + Math.sin(col * 0.7 + (seed % 7)) * 1.3))}
            fill={row > 4 && (col + seed) % 4 === 0 ? second : first}
          />,
        )
  } else if (kind === 5) {
    for (let i = 0; i < 4; i += 1) {
      const y = 104 + i * 25
      const phase = draw() * 6
      const wave = Array.from(
        { length: 16 },
        (_, at) => `L${at * 10} ${fixed(y + 11 * Math.sin(phase + at * 0.42))}`,
      )
      shapes.push(<path key={i} d={`M0 200${wave.join('')}V200z`} fill={[first, third, second, first][i]} />)
    }
  } else {
    for (let i = 0; i < 5; i += 1)
      shapes.push(
        <path
          key={i}
          d={`M${i * 30} 200V${192 - i * 21}h${152 - i * 30}V200z`}
          fill={[first, second, third, first, second][i]}
        />,
      )
  }
  return (
    <svg viewBox="0 0 150 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={art}>
      {shapes}
    </svg>
  )
}

const Disc = ({ label }: { label: string }) => (
  <svg
    viewBox="0 0 100 100"
    aria-hidden="true"
    className="absolute top-[4%] -right-[24%] -z-1 h-[92%] cover-disc transition-[right] duration-300 ease-glass group-hover:-right-[32%]"
  >
    <circle cx="50" cy="50" r="49.4" fill="var(--disc)" stroke="var(--disc-rim)" strokeWidth="1.2" />
    {[45, 40, 35, 30, 25].map((r) => (
      <circle key={r} cx="50" cy="50" r={r} fill="none" className="stroke-white/13" />
    ))}
    <path d="M50 50 86 15a50 50 0 0 1 12 22z" className="fill-white/14" />
    <path d="M50 50 14 85A50 50 0 0 1 2 63z" className="fill-white/10" />
    <circle cx="50" cy="50" r="17" fill={label} />
    <circle cx="50" cy="50" r="3" fill="var(--disc-hole)" />
  </svg>
)
