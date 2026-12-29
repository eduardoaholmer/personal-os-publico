import { type CSSProperties, type ReactNode, useState } from 'react'

import { cn } from '@/lib/cn'
import { localDateKey, shortDate } from '@/lib/dates'

import { type WorkoutOverview } from '../hooks'
import { count, dayTitle } from '../labels'
import { formatNumber, planLabel } from '../logic'
import { topLoad } from '../plates'
import { advice, loadStory, nextLoad, type Past, pastOf } from '../progress'
import { type Exercise } from '../types'
import { RaiseButton } from './Hero'
import { Plate } from './Plate'

/** Quantos treinos cabem na barra sem apertar. */
const SHOWN = 12

/** As cargas de um exercício: a história, um treino por anilha e o que fazer hoje. */
export function Loads({
  exercise,
  overview,
  onRaise,
  close,
}: {
  exercise: Exercise
  overview: WorkoutOverview
  onRaise: (exercise: Exercise, kg: number) => void
  /** O botão de fechar, quando abre por cima da tela. */
  close?: ReactNode
}) {
  const { history, running, today, timeZone } = overview
  const past = pastOf(history, exercise)
  const raise = running ? null : nextLoad(exercise, past)
  const [title, detail] = loadStory(past, today, timeZone)
  const [strong, hint] = advice(exercise, past)
  const facts = [exercise.muscle, exercise.rest ? `descanso de ${exercise.rest} s` : 'sem descanso']
  return (
    <>
      <div className="flex min-h-6 items-baseline gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="m-0 min-w-0 font-display text-[18px] leading-[1.3] font-semibold break-words md:text-widget">
            {exercise.name}
          </h2>
          <span className="text-[13px] text-fg-3">{facts.filter(Boolean).join(', ')}</span>
        </div>
        {close}
      </div>
      <div>
        <h3 className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[24px]">
          {title}
        </h3>
        <p className="m-0 mt-1 text-[14.5px] leading-normal text-fg-2">{detail}</p>
      </div>
      {past.length ? <Chart key={exercise.id} exercise={exercise} past={past} overview={overview} /> : null}
      <div className="mt-auto flex gap-4 border-t border-divider pt-4 max-md:flex-col md:items-center">
        <p className="m-0 min-w-0 flex-1 text-[14.5px] leading-normal text-fg-2">
          <b className="block font-semibold text-fg-1">{strong}</b> {hint}
        </p>
        {raise ? <RaiseButton exercise={exercise} to={raise} onRaise={onRaise} /> : null}
      </div>
    </>
  )
}

type Column = { key: string; kg: number; day: string; text: string; plan: boolean }

/** Uma anilha por treino, na altura da maior carga do dia, e a de hoje em contorno amarelo. */
function Chart({
  exercise,
  past,
  overview: { today, timeZone },
}: {
  exercise: Exercise
  past: Past[]
  overview: WorkoutOverview
}) {
  const [seen, setSeen] = useState<string | null>(null)
  const done: Column[] = past
    .slice(0, SHOWN)
    .map((p) => ({
      key: p.id,
      kg: p.kg,
      day: localDateKey(new Date(p.at), timeZone),
      text: p.label,
      plan: false,
    }))
    .reverse()
  const last = done.at(-1)
  const columns: Column[] =
    last?.day === today
      ? done
      : [...done, { key: 'hoje', kg: exercise.kg, day: today, text: planLabel(exercise), plan: true }]
  const top = topLoad(columns.map((c) => c.kg))
  const read = done.find((c) => c.key === seen) ?? last
  const named = labelled(columns)

  return (
    <div className="flex flex-col gap-4">
      <ol
        aria-label="Carga em cada treino"
        className="relative m-0 grid list-none px-0 pt-6 pb-0 [--alt:176px] md:px-3.5"
        style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
      >
        <i
          aria-hidden="true"
          className="absolute inset-x-0 top-[calc(24px+var(--alt)/2-4px)] h-2 rounded-full opacity-75 metal"
        />
        {columns.map((column, i) => {
          const { key, kg, day, text, plan } = column
          // Sem carga também foi treino: aparece, mas baixinho.
          const height = kg > 0 ? Math.max(4, Math.round((kg / top) * 100)) : 18
          const fromEnd = columns.length - 1 - i
          const date = day === today ? 'hoje' : shortDate(day, Number(today.slice(0, 4)))
          return (
            <li
              key={key}
              onPointerEnter={() => setSeen(plan ? null : key)}
              onPointerDown={() => setSeen(plan ? null : key)}
              className={cn(
                'group/day relative flex flex-col items-center gap-2.5 text-[12.5px]',
                day === today ? 'text-lume' : 'text-fg-3',
              )}
            >
              <span aria-hidden="true" className="relative flex h-(--alt) w-full items-center justify-center">
                <Plate
                  tone={plan ? 'plan' : column === last ? 'done' : 'plain'}
                  height={height}
                  className={cn(
                    'w-[min(20px,78%)] rounded-[6px] md:w-[min(26px,72%)] md:rounded-[8px]',
                    !plan && 'group-hover/day:brightness-[1.18]',
                  )}
                />
                {named.has(i) ? (
                  <span
                    className={cn(
                      'absolute bottom-[calc(50%+var(--alt)*var(--half)+6px)] left-1/2 -translate-x-1/2 text-[13px] font-semibold whitespace-nowrap tabular',
                      plan ? 'text-lume' : 'text-fg-1',
                    )}
                    style={{ '--half': height / 200 } as CSSProperties}
                  >
                    {formatNumber(kg)}
                  </span>
                ) : null}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'h-[18px] whitespace-nowrap',
                  fromEnd % 2 !== 0 && 'invisible',
                  fromEnd % 4 !== 0 && 'max-md:invisible',
                )}
              >
                {date}
              </span>
              <span className="sr-only">
                {day === today ? 'Hoje' : date}: {text}
              </span>
            </li>
          )
        })}
      </ol>
      {read ? (
        <p aria-hidden="true" className="m-0 min-h-[21px] text-[14px] text-fg-2 tabular">
          <b className="font-semibold text-fg-1">{dayTitle(read.day, today)}</b> {read.text}
        </p>
      ) : null}
      {past.length > SHOWN ? (
        <p className="m-0 -mt-2 text-[13px] text-fg-3">
          Os últimos {count(SHOWN, 'treino', 'treinos')} de {past.length}.
        </p>
      ) : null}
    </div>
  )
}

/** Onde escrever a carga: quando ela muda, sem um número encostar no outro. A mais nova tem a vez. */
function labelled(columns: Column[]): Set<number> {
  const shown = new Set<number>()
  for (let i = columns.length - 1; i >= 0; i -= 1) {
    const { kg, plan } = columns[i] as Column
    if (!kg || !(plan || i === 0 || kg !== columns[i - 1]?.kg)) continue
    const wide = Math.max(formatNumber(kg).length, formatNumber(columns[i + 1]?.kg ?? 0).length) > 3
    if (!(wide && shown.has(i + 1))) shown.add(i)
  }
  return shown
}
