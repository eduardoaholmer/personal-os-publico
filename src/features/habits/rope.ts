import { addDays, daysBetween } from '@/lib/dates'
import { parseFrequency } from '@/lib/frequency'

import {
  asksOn,
  dayState,
  firstDay,
  type HabitDays,
  MARK_BACK_DAYS,
  pausedOn,
  type Run,
  runsOf,
  weekOf,
} from './logic'

/** Dias inteiros até a corda chegar ao tom mais claro. */
const FULL_DAYS = 21

/** Quanto a corda está acesa, de 0 a 1. */
const glow = (days: number) => Math.min(1, Math.max(0, days) / FULL_DAYS)

/** O pedaço sem falta em que o dia está e há quantos dias ele vinha inteiro. */
const glowOn = (runs: Run[], day: string) => {
  const run = runs.find((r) => day >= r.from && day <= r.to)
  return run ? glow(daysBetween(run.from, day)) : 0
}

/**
 * tube: dias feitos em seguida; link: a linha entre um dia feito e o próximo que o hábito pede;
 * hole: o dia perdido; pause: dias em pausa; wait: o que falta para hoje entrar.
 */
export type RopePiece = {
  kind: 'link' | 'pause' | 'wait' | 'tube' | 'hole'
  /** Dias a partir de hoje: 0 é hoje, -1 é ontem. */
  from: number
  to: number
  /** Quanto está acesa no começo e no fim. */
  start: number
  end: number
  /** Continua para antes do que aparece. */
  fades: boolean
  /** Faz parte da sequência de agora. */
  live: boolean
}

/** A corda de um hábito nos últimos `back` dias, de trás para a frente do desenho. */
export function ropeOf(habit: HabitDays, today: string, weekStart: number, back: number): RopePiece[] {
  const runs = runsOf(habit, today, weekStart)
  const daily = parseFrequency(habit.frequency).kind === 'daily'
  const live = runs.find((run) => run.live)
  const waits = live && !habit.done.has(today) && asksOn(habit, today, today, weekStart)
  const at = (offset: number) => addDays(today, offset)
  const runOn = (day: string) => runs.find((run) => day >= run.from && day <= run.to)
  const lines: RopePiece[] = []
  const marks: RopePiece[] = []

  /** O que passa por este dia, por baixo dos dias feitos. */
  const lineOn = (day: string): 'link' | 'pause' | 'wait' | null => {
    if (habit.done.has(day)) return daily ? null : 'link'
    if (pausedOn(habit.pauses, day)) return 'pause'
    if (runOn(day)) return daily ? null : 'link'
    return waits && day > live.to ? 'wait' : null
  }

  for (let offset = -back; offset <= 0; offset += 1) {
    const day = at(offset)
    const run = runOn(day)
    const before = lines.at(-1)
    const kind = lineOn(day)
    if (kind && before?.kind === kind && before.to === offset - 1 && (kind !== 'link' || run?.from !== day))
      before.to = offset
    else if (kind) {
      const end = run ? glow(daysBetween(run.from, run.to)) : 0
      const fades = offset === -back && lineOn(at(offset - 1)) === kind
      lines.push({ kind, from: offset, to: offset, start: end, end, fades, live: Boolean(run?.live) })
    }

    if (dayState(habit, day, today) === 'missed')
      marks.push({ kind: 'hole', from: offset, to: offset, start: 0, end: 0, fades: false, live: false })
    if (!habit.done.has(day)) continue
    const tube = marks.at(-1)
    if (tube?.kind === 'tube' && tube.to === offset - 1) {
      tube.to = offset
      tube.end = glowOn(runs, day)
      tube.live = Boolean(run?.live)
    } else {
      const start = glowOn(runs, day)
      marks.push({
        kind: 'tube',
        from: offset,
        to: offset,
        start,
        end: start,
        fades: offset === -back && habit.done.has(at(offset - 1)),
        live: Boolean(run?.live),
      })
    }
  }
  return [...lines, ...marks]
}

export type RopeLayout = {
  /** Dias finos antes dos sete largos. */
  older: number
  /** Larguras em px: o nome, o número da sequência (0 = não cabe) e a coluna de hoje. */
  name: number
  count: number
  now: number
  gap: number
}

/** Os últimos dias ainda se marcam: precisam caber no dedo. */
export const RECENT_DAYS = MARK_BACK_DAYS
export const RECENT_WIDTH = 44
/** Mais fino que isto, um dia só some. */
const MIN_OLDER_WIDTH = 7
const MAX_OLDER = 28

/** Quantos dias cabem na largura da lista, sempre em semanas inteiras. Sem medida, mostra tudo. */
export function ropeLayout(width: number): RopeLayout {
  const base =
    !width || width >= 960
      ? { name: 206, count: 104, now: 136, gap: 14 }
      : width >= 800
        ? { name: 172, count: 98, now: 124, gap: 12 }
        : { name: 172, count: 0, now: 118, gap: 12 }
  if (!width) return { ...base, older: MAX_OLDER }
  const fixed = base.name + base.count + base.gap * (base.count ? 2 : 1) + base.now
  const rest = width - fixed - RECENT_DAYS * RECENT_WIDTH
  const older = Math.floor(rest / MIN_OLDER_WIDTH / 7) * 7
  return { ...base, older: Math.min(MAX_OLDER, Math.max(0, older)) }
}

export type MapDay = { day: string; state: ReturnType<typeof dayState> | 'before'; glow: number }

/** O mapa do hábito: uma linha por dia da semana e uma coluna por semana, a partir do começo dele. */
export function habitMap(habit: HabitDays, today: string, weekStart: number, weeks: number): MapDay[][] {
  const runs = runsOf(habit, today, weekStart)
  const latest = addDays(weekOf(today, weekStart)[0] as string, -7 * (weeks - 1))
  const born = weekOf(firstDay(habit), weekStart)[0] as string
  const start = born > latest ? born : latest
  return Array.from({ length: 7 }, (_, row) =>
    Array.from({ length: weeks }, (_, column) => {
      const day = addDays(start, column * 7 + row)
      const state = dayState(habit, day, today)
      const before = state !== 'done' && (day < habit.starts_on || day > today)
      return { day, state: before ? 'before' : state, glow: state === 'done' ? glowOn(runs, day) : 0 }
    }),
  )
}
