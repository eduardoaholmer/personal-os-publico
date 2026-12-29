import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { type Clock } from '../overview'
import { type Leg, type Pace, paceText, suggestedDay, type Verdict, verdictOf } from '../pace'
import { dateText } from '../words'
import { TextLink } from './parts'

const TONE: Record<NonNullable<Verdict['tone']>, string> = {
  ok: 'text-success-soft',
  late: 'text-danger-soft',
  over: 'text-warning-fg',
}

/** O sinal não fica sozinho no fim da linha. */
const joined = (said: string) => said.replace(/^([✓!]) /, '$1\u00a0')

/** "5 tarefas para 9 dias. ! No seu ritmo, passa 6 dias." */
export function VerdictText({ leg, lead }: { leg: Leg; lead?: ReactNode }) {
  const { before, said, tone, after } = verdictOf(leg)
  return (
    <p className="m-0 text-[13.5px] leading-normal text-fg-2 tabular">
      {lead}
      {before ? `${before} ` : null}
      {said ? <span className={cn('font-semibold', tone && TONE[tone])}>{joined(said)}</span> : null}
      {after ? ` ${after}` : null}
    </p>
  )
}

export type LegActions = {
  onMove: (leg: Leg, day: string) => void
  onFinish: (leg: Leg) => void
}

/** Um passo só: concluir o que já está pronto ou aceitar a data do ritmo. Nada muda sozinho. */
export function LegAction({ leg, clock, onMove, onFinish }: LegActions & { leg: Leg; clock: Clock }) {
  const { milestone, total, open, room } = leg
  const day = suggestedDay(leg)
  if (total && !open)
    return (
      <TextLink onClick={() => onFinish(leg)}>
        Concluir marco<span className="sr-only">: {milestone.name}</span>
      </TextLink>
    )
  if (!day) return null
  return (
    <TextLink onClick={() => onMove(leg, day)}>
      <span className="sr-only">{milestone.name}: </span>
      {room === null ? 'Marcar' : 'Mudar para'} {dateText(day, clock.today)}
    </TextLink>
  )
}

/** As últimas quatro semanas em barras, e em quantos dias sai uma tarefa. */
export function PaceCard({ pace, className }: { pace: Pace; className?: string }) {
  const most = Math.max(1, ...pace.weeks)
  return (
    <div className={className}>
      <h3 className="m-0 font-display text-[15.5px] leading-snug font-semibold tracking-[-0.015em]">
        Seu ritmo
      </h3>
      <div
        role="img"
        aria-label={`Tarefas concluídas por semana, da mais antiga para esta: ${pace.weeks.join(', ')}`}
        className="flex h-[50px] items-end gap-2 max-[73.74rem]:col-start-2 max-[73.74rem]:row-span-2 max-[73.74rem]:row-start-1 max-[73.74rem]:h-11"
      >
        {pace.weeks.map((n, i) => (
          <i
            key={i}
            className={cn(
              'min-h-1 flex-1 rounded-[7px]',
              !n ? 'bg-fill-active' : i === 3 ? 'bg-lume shadow-lume' : 'step-up',
            )}
            style={{ height: `${(n / most) * 100}%` }}
          />
        ))}
      </div>
      <p className="m-0 text-[13.5px] leading-normal text-fg-2">{paceText(pace)}</p>
    </div>
  )
}

/** A régua do marco: até onde vão as tarefas no ritmo de agora, a data dele e o que passa. */
export function LegBar({ leg, most }: { leg: Leg; most: number }) {
  if (leg.room === null) return null
  const { room, needs, over } = leg
  // Com um marco bem longe, a régua dos que estão perto sumiria: nenhuma fica menor que um terço.
  const own = Math.max(room, needs ?? 0, 1)
  const size = Math.max(own / most, 1 / 3)
  const at = (days: number) => `${(days / own) * size * 100}%`
  const bar = 'absolute top-[3px] left-0 h-2'
  return (
    <div aria-hidden="true" className="relative my-1 mr-[9px] h-3.5">
      <i className={cn(bar, 'rounded-full inset-ring inset-ring-rail')} style={{ width: at(room) }} />
      {needs ? (
        <i className={cn(bar, 'rounded-full step')} style={{ width: at(Math.min(needs, room)) }} />
      ) : null}
      {over > 0 ? (
        <i className={cn(bar, 'rounded-r-full over')} style={{ left: at(room), width: at(over) }} />
      ) : null}
      <i
        className="absolute top-0 -ml-[6.5px] size-[13px] rotate-45 rounded-[3px] bg-violet-soft outline-3 outline-road-ring"
        style={{ left: at(room) }}
      />
    </div>
  )
}
