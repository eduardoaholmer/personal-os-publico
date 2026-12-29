import { hours } from '@/features/studies'

import { type PastDay } from './logic'
import { listOf } from './words'

/** Uma semana em seis números. Estudo em ms. */
export type Totals = Record<Kind, number>
type Kind = 'tasks' | 'habits' | 'workouts' | 'study' | 'meetings' | 'notes'

/** Compromisso de vários dias conta uma vez. */
export const totalsOf = (days: PastDay[], habits: number): Totals => ({
  tasks: days.reduce((sum, day) => sum + day.tasks.length, 0),
  habits,
  workouts: days.reduce((sum, day) => sum + day.workouts.length, 0),
  study: days.reduce((sum, day) => sum + day.study, 0),
  meetings: new Set(days.flatMap((day) => day.meetings.map((meeting) => meeting.key))).size,
  notes: days.reduce((sum, day) => sum + day.notes, 0),
})

export type Metric = {
  kind: Kind
  /** Seis semanas, a revisada por último. */
  values: number[]
  /** O número de cada semana como se lê. */
  texts: string[]
  unit: string
  /** Contra a semana anterior. */
  change: { text: string; up: boolean }
}

const KINDS: { kind: Kind; name: string; one: string; many: string }[] = [
  { kind: 'tasks', name: 'tarefas', one: 'tarefa', many: 'tarefas' },
  { kind: 'habits', name: 'hábitos', one: 'hábito', many: 'hábitos' },
  { kind: 'workouts', name: 'treinos', one: 'treino', many: 'treinos' },
  { kind: 'study', name: 'estudo', one: 'de estudo', many: 'de estudo' },
  { kind: 'meetings', name: 'compromissos', one: 'compromisso', many: 'compromissos' },
  { kind: 'notes', name: 'anotações', one: 'anotação', many: 'anotações' },
]

const MORE = 1.25
const LESS = 0.75
/** Diferença menor que isto não é notícia: uma a mais, ou quinze minutos. */
const NOTICEABLE = (kind: Kind) => (kind === 'study' ? 15 * 60_000 : 1)
/** Com menos semanas que isto antes desta, ainda não há um costume. */
const ENOUGH_WEEKS = 2

const textOf = (kind: Kind, value: number) => (kind === 'study' ? hours(value) : String(value))

/**
 * As seis semanas viram uma frase e um cartão por assunto. O costume é a média das semanas anteriores,
 * a partir da primeira com algum registro. Semana que ainda não acabou não é cobrada pelo que falta.
 */
export function readNumbers(
  weeks: Totals[],
  { habitsAsked, running }: { habitsAsked: number; running: boolean },
): { title: string; metrics: Metric[] } {
  const now = weeks[weeks.length - 1] as Totals
  const last = weeks[weeks.length - 2] as Totals
  const before = weeks.slice(0, -1)
  const started = before.findIndex((week) => KINDS.some(({ kind }) => week[kind] > 0))
  const known = started < 0 ? [] : before.slice(started)

  const above: string[] = []
  const below: string[] = []
  if (known.length >= ENOUGH_WEEKS)
    for (const { kind, name } of KINDS) {
      const usual = known.reduce((sum, week) => sum + week[kind], 0) / known.length
      if (!usual || Math.abs(now[kind] - usual) < NOTICEABLE(kind)) continue
      if (now[kind] >= usual * MORE) above.push(name)
      else if (now[kind] <= usual * LESS && !running) below.push(name)
    }

  let title = 'Uma semana dentro do costume'
  if (above.length)
    title = `Mais ${listOf(above)} do que o costume${below.length ? `, menos ${listOf(below)}` : ''}`
  else if (below.length) title = `Menos ${listOf(below)} do que o costume`
  else if (running) title = 'A semana até agora'
  else if (known.length < ENOUGH_WEEKS) title = 'A semana em números'

  const metrics = KINDS.filter(({ kind }) => weeks.some((week) => week[kind] > 0)).map(
    ({ kind, one, many }): Metric => {
      const diff = now[kind] - last[kind]
      let text = 'igual à anterior'
      if (diff > 0) text = `${textOf(kind, diff)} a mais`
      else if (diff < 0)
        text = running ? `${textOf(kind, last[kind])} na anterior` : `${textOf(kind, -diff)} a menos`
      return {
        kind,
        values: weeks.map((week) => week[kind]),
        texts: weeks.map((week) => textOf(kind, week[kind])),
        unit:
          kind === 'habits' && habitsAsked
            ? `de ${habitsAsked} ${habitsAsked === 1 ? 'hábito' : 'hábitos'}`
            : now[kind] === 1
              ? one
              : many,
        change: { text, up: diff > 0 },
      }
    },
  )
  return { title, metrics }
}
