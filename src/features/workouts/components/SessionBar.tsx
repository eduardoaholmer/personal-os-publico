import { cn } from '@/lib/cn'

import { formatNumber, volumeOf } from '../logic'
import { perRow, plateHeight, platesOf, setsOf, topLoad } from '../plates'
import { type Exercise, type WorkoutSession } from '../types'
import { Plate } from './Plate'

/** A série aberta agora e a carga escolhida para ela. */
export type Turn = { exercise: string; n: number; kg: number }

/** O treino inteiro numa barra: o que já foi aceso, a série de agora em amarelo e o resto no contorno. */
export function WholeBar({ session, turn }: { session: WorkoutSession; turn: Turn | null }) {
  const plates = platesOf(session)
  const isTurn = (exercise: Exercise, n: number) => turn?.exercise === exercise.id && turn.n === n
  const total = setsOf(session.plan)
  const done = plates.reduce((sum, { sets }) => sum + sets.filter((s) => s.entry).length, 0)
  const top = topLoad([...plates.flatMap(({ sets }) => sets.map((s) => s.kg)), turn?.kg ?? 0])
  const crowded = total > 40
  return (
    <div className="flex flex-col gap-2">
      <div
        aria-hidden="true"
        className="relative grid h-[46px] px-2.5 md:h-[54px] md:px-4 short:h-10"
        style={{ gridTemplateColumns: session.plan.map((e) => `minmax(0, ${e.sets + 0.6}fr)`).join(' ') }}
      >
        <i className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 rounded-full opacity-80 metal" />
        {plates.map(({ exercise, sets }, i) => (
          <span
            key={exercise.id}
            className={cn(
              'flex h-full items-center justify-center',
              crowded ? 'gap-px px-0.5' : 'gap-0.5 px-1',
            )}
          >
            {sets.map(({ n, kg, entry }) => {
              const now = isTurn(exercise, n)
              return (
                <Plate
                  key={n}
                  tone={now ? 'now' : entry ? 'done' : 'todo'}
                  height={plateHeight(now && turn ? turn.kg : kg, top)}
                  delay={turn ? undefined : (i * 3 + n) * 22}
                  className="min-w-px shrink basis-[11px] rounded-[4px]"
                />
              )
            })}
          </span>
        ))}
      </div>
      <p className={cn('m-0 flex justify-between gap-3 text-[13.5px] text-fg-2 tabular', !turn && 'sr-only')}>
        <span>
          <b className="font-semibold text-fg-1">{done}</b> de {total} séries
        </span>
        <span>
          <b className="font-semibold text-fg-1">{formatNumber(volumeOf(session.entries))} kg</b> levantados
        </span>
      </p>
    </div>
  )
}

/** As séries do exercício de agora, grandes. Tocar numa feita abre a correção. */
export function SetPlates({
  session,
  exercise,
  turn,
  status,
  onFix,
}: {
  session: WorkoutSession
  exercise: Exercise
  turn: Turn
  /** O que está escrito embaixo da série de agora: "agora", "a seguir" ou "corrigir". */
  status: string
  onFix: (n: number) => void
}) {
  const sets = platesOf({ ...session, plan: [exercise] })[0]?.sets ?? []
  const top = topLoad([turn.kg, ...sets.map((s) => s.kg)]) * 1.12
  const row = perRow(sets.length, 6)
  const rows = Array.from({ length: Math.ceil(sets.length / row) }, (_, i) =>
    sets.slice(i * row, (i + 1) * row),
  )
  const cell =
    'flex w-full flex-col items-center gap-[9px] rounded-[14px] border-0 bg-transparent p-0 pb-1.5 text-center text-[13.5px] leading-[1.3] tabular short:gap-1'
  return (
    <div className="flex flex-col gap-2">
      {rows.map((list) => (
        <ol
          key={list[0]?.n}
          aria-label={
            rows.length > 1
              ? `Séries ${list[0]?.n} a ${list.at(-1)?.n} de ${exercise.name}`
              : `Séries de ${exercise.name}`
          }
          className={cn(
            'relative m-0 flex list-none justify-center gap-1.5 px-3.5 py-0 md:gap-2 md:px-6',
            rows.length > 1
              ? '[--alt:76px]'
              : '[--alt:clamp(96px,16vh,150px)] md:[--alt:138px] short:[--alt:70px]',
          )}
        >
          <i
            aria-hidden="true"
            className="absolute inset-x-0 top-[calc(var(--alt)/2-5px)] h-2.5 rounded-full metal"
          />
          {list.map(({ n, kg, entry }) => {
            const now = n === turn.n
            const plate = (
              <span aria-hidden="true" className="flex h-(--alt) w-full items-center justify-center">
                <Plate
                  tone={now ? 'now' : entry ? 'done' : 'todo'}
                  // A que falta acompanha a carga de agora: é com ela que a próxima abre.
                  height={plateHeight(now || !entry ? turn.kg : kg, top)}
                  className="w-[min(40px,82%)] rounded-[12px]"
                />
              </span>
            )
            return (
              <li key={n} className="flex min-w-0 shrink basis-[76px]">
                {entry && !now ? (
                  <button
                    type="button"
                    onClick={() => onFix(n)}
                    className={cn(cell, 'cursor-pointer text-fg-1 hover:bg-hover focus-visible:shadow-focus')}
                  >
                    {plate}
                    <span>
                      <span className="sr-only">Corrigir série {n}, feita:</span> {entry.reps} ×{' '}
                      {formatNumber(entry.kg)}
                    </span>
                  </button>
                ) : (
                  <div className={cn(cell, now ? 'font-semibold text-lume' : 'text-fg-3')}>
                    {plate}
                    <span>
                      <span className="sr-only">Série {now ? `${n}, ` : ''}</span>
                      {now ? status : n}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      ))}
    </div>
  )
}
