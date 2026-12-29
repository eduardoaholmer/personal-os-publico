import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { planLabel } from '../logic'
import { perRow, plateHeight, topLoad } from '../plates'
import { type Exercise } from '../types'
import { Plate } from './Plate'

/**
 * A barra em pé, com uma coluna por exercício. A altura vem de `--alt` e a sobra de cada ponta, de `--end`.
 * Ficha comprida vira mais de uma barra.
 */
export function Barbell({
  cells,
  max,
  label,
  className,
}: {
  cells: { key: string; node: ReactNode }[]
  /** Exercícios por barra, no máximo. */
  max: number
  /** Sem nome, a barra é só desenho. */
  label?: string
  className: string
}) {
  const row = perRow(cells.length, max)
  return (
    <ol
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('m-0 grid list-none gap-y-6.5 px-(--end) py-0', className)}
      style={{ gridTemplateColumns: `repeat(${row}, minmax(0, 1fr))` }}
    >
      {cells.map(({ key, node }, i) => {
        const first = i % row === 0
        const last = i % row === row - 1 || i === cells.length - 1
        return (
          <li key={key} className="relative flex min-w-0 flex-col items-center gap-0.5">
            <i
              aria-hidden="true"
              className={cn(
                'absolute top-[calc(var(--alt)/2-5px)] h-2.5 metal',
                first ? '-left-(--end) rounded-l-full' : 'left-0',
                last ? '-right-(--end) rounded-r-full' : 'right-0',
              )}
            />
            {first ? <Collar className="left-[calc(var(--end)*-1+var(--end)/2)] -translate-x-1/2" /> : null}
            {last ? <Collar className="right-[calc(var(--end)*-1+var(--end)/2)] translate-x-1/2" /> : null}
            {first ? null : (
              <i
                aria-hidden="true"
                className="absolute top-[calc(var(--alt)/2-11px)] -left-[3px] h-[22px] w-1.5 rounded-[3px] metal"
              />
            )}
            {node}
          </li>
        )
      })}
    </ol>
  )
}

const Collar = ({ className }: { className: string }) => (
  <i
    aria-hidden="true"
    className={cn(
      'absolute top-[calc(var(--alt)/2-17px)] h-[34px] w-[9px] rounded-[4px] bg-collar max-md:w-1.5',
      className,
    )}
  />
)

/** As anilhas de um exercício, uma por série. */
export function Stack({
  exercise,
  top,
  className,
  plate,
  order,
}: {
  exercise: Pick<Exercise, 'sets' | 'kg'>
  /** A maior carga da barra. */
  top: number
  className?: string
  plate: string
  /** Lugar do exercício na barra: as anilhas entram uma depois da outra. */
  order?: number
}) {
  return (
    <span aria-hidden="true" className={cn('flex h-(--alt) w-full items-center justify-center', className)}>
      {Array.from({ length: exercise.sets }, (_, i) => (
        <Plate
          key={i}
          height={plateHeight(exercise.kg, top)}
          delay={order === undefined ? undefined : Math.min(700, (order * 3 + i) * 28)}
          className={cn('min-w-0.5 shrink', plate)}
        />
      ))}
    </span>
  )
}

/** A ficha que está sendo escrita, já na barra. */
export function BarPreview({ exercises, max }: { exercises: Omit<Exercise, 'id'>[]; max: number }) {
  const top = topLoad(exercises.map((e) => e.kg))
  return (
    <Barbell
      max={max}
      className="[--alt:120px] [--end:18px] md:[--end:26px]"
      cells={exercises.map((exercise, i) => ({
        key: String(i),
        node: (
          <>
            <Stack
              exercise={exercise}
              top={top}
              className="gap-[3px]"
              plate="basis-[7px] rounded-[3px] md:basis-[11px] md:rounded-[4px]"
            />
            <b className="mt-1.5 line-clamp-2 px-1 text-center text-[13px] leading-[1.3] font-semibold break-words max-md:hidden">
              {exercise.name}
            </b>
            <small className="text-center text-[12.5px] text-fg-2 tabular max-md:hidden">
              {planLabel(exercise)}
            </small>
          </>
        ),
      }))}
    />
  )
}
