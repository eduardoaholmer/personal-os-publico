import { addDays, daysBetween, localDateKey, shortDate } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { finishedSessions, formatNumber, isOf, kgLabel, setsLabel } from './logic'
import { type Entry, type Exercise, type WorkoutSession } from './types'

/** De quanto em quanto a carga sobe, nos botões e na sugestão. */
export const LOAD_STEP = 2
const MAX_LOAD = 1000

/** Um exercício num treino já feito. */
export type Past = {
  id: string
  at: string
  /** A maior carga do dia. */
  kg: number
  entries: Entry[]
  /** Repetições que faltaram para o que a ficha pedia naquele dia. */
  missed: number
  /** "4 × 10 · 50 kg". */
  label: string
}

/** Este exercício em cada treino encerrado, do mais recente ao mais antigo. */
export function pastOf(sessions: WorkoutSession[], exercise: Pick<Exercise, 'id' | 'name'>): Past[] {
  const matches = isOf(exercise)
  return finishedSessions(sessions).flatMap((session) => {
    const entries = session.entries.filter((e) => matches(e.exercise, e.name))
    if (!entries.length) return []
    const missed = session.plan
      .filter((e) => matches(e.id, e.name))
      .flatMap((e) =>
        Array.from({ length: e.sets }, (_, i) => {
          const done = entries.find((entry) => entry.exercise === e.id && entry.n === i + 1)
          return Math.max(0, e.reps - (done?.reps ?? 0))
        }),
      )
      .reduce((sum, n) => sum + n, 0)
    const kg = Math.max(...entries.map((e) => e.kg))
    return [{ id: session.id, at: session.started_at, kg, entries, missed, label: setsLabel(entries) }]
  })
}

/** Fez tudo o que a ficha pede hoje, na carga de hoje. */
const isFull = (past: Past | undefined, exercise: Exercise) =>
  Boolean(past) &&
  (past?.entries.filter((e) => e.reps >= exercise.reps && e.kg >= exercise.kg).length ?? 0) >= exercise.sets

/**
 * A carga que dá para tentar: só depois de dois treinos seguidos com todas as repetições feitas no peso da
 * ficha. É sugestão: a ficha só muda quando a pessoa toca.
 */
export function nextLoad(exercise: Exercise, past: Past[]): number | null {
  const [last, before] = past
  if (exercise.kg <= 0 || last?.kg !== exercise.kg) return null
  if (!isFull(last, exercise) || !isFull(before, exercise)) return null
  const next = Math.round((exercise.kg + LOAD_STEP) * 100) / 100
  return next > MAX_LOAD ? null : next
}

const missing = (n: number) => (n === 1 ? 'Faltou 1 repetição' : `Faltaram ${n} repetições`)

/** O que o último treino diz sobre a carga de hoje: uma frase forte e o que fazer. */
export function advice(exercise: Exercise, past: Past[]): [string, string] {
  const [last] = past
  if (!last) return ['Primeira vez', 'Comece leve. A carga que você usar fica na ficha.']
  if (exercise.kg <= 0 && last.kg <= 0)
    return [
      last.missed ? `${missing(last.missed)} na última vez` : 'Tudo feito na última vez',
      'Sem carga, o que cresce são as repetições.',
    ]
  const next = nextLoad(exercise, past)
  if (next) return ['Dois treinos seguidos com tudo feito', `Dá para tentar ${kgLabel(next)}.`]
  if (last.kg !== exercise.kg)
    return [
      exercise.kg > 0
        ? `Hoje ${exercise.kg > last.kg ? 'sobe' : 'desce'} para ${kgLabel(exercise.kg)}`
        : 'Hoje é sem carga',
      last.kg > 0 ? `Na última vez foi ${kgLabel(last.kg)}.` : 'Na última vez foi sem carga.',
    ]
  if (last.missed) return [`${missing(last.missed)} na última vez`, `Hoje continua em ${kgLabel(last.kg)}.`]
  return [
    'Tudo feito na última vez',
    isFull(last, exercise)
      ? `Mais um treino assim e dá para subir de ${kgLabel(exercise.kg)}.`
      : `Com ${exercise.sets} × ${exercise.reps} em ${kgLabel(exercise.kg)} por dois treinos, dá para subir.`,
  ]
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** De onde a carga saiu e onde está: "De 42 para 50 kg", "Em 10 semanas, 11 treinos. …". */
export function loadStory(past: Past[], today: string, timeZone: string): [string, string] {
  const last = past[0]
  const first = past.at(-1)
  if (!last || !first) return ['Ainda sem treino', 'O primeiro treino começa a barra.']
  const dayOf = (at: string) => localDateKey(new Date(at), timeZone)
  const best = Math.max(...past.map((p) => p.kg))
  const same = past.every((p) => p.kg === last.kg)
  const title = !best
    ? 'Sempre sem carga'
    : same
      ? `${kgLabel(last.kg)} desde o começo`
      : first.kg === last.kg
        ? `De volta a ${kgLabel(last.kg)}`
        : `De ${last.kg ? formatNumber(first.kg) : kgLabel(first.kg)} para ${kgLabel(last.kg)}`
  const weeks = Math.max(1, Math.round(daysBetween(dayOf(first.at), dayOf(last.at)) / 7))
  const bestDay = dayOf(past.findLast((p) => p.kg === best)?.at ?? last.at)
  const record =
    best && !same
      ? ` A maior carga saiu ${bestDay === today ? 'hoje' : `em ${shortDate(bestDay, Number(today.slice(0, 4)))}`}.`
      : ''
  return [
    title,
    `Em ${count(weeks, 'semana', 'semanas')}, ${count(past.length, 'treino', 'treinos')}.${record}`,
  ]
}

/** Os exercícios que bateram a própria maior carga, por treino. A primeira vez não conta. */
export function recordsBySession(sessions: WorkoutSession[]): Map<string, Set<string>> {
  const keyById = new Map<string, string>()
  const best = new Map<string, number>()
  const records = new Map<string, Set<string>>()
  const oldestFirst = [...sessions].sort((a, b) => a.started_at.localeCompare(b.started_at))
  for (const session of oldestFirst) {
    const today = new Map<string, { exercise: string; kg: number }>()
    for (const { exercise, name, kg } of session.entries) {
      // O mesmo exercício em fichas diferentes é um só: vale o id ou o nome.
      const key = keyById.get(exercise) ?? normalize(name.trim())
      keyById.set(exercise, key)
      if (kg > (today.get(key)?.kg ?? -1)) today.set(key, { exercise, kg })
    }
    const broken = new Set<string>()
    for (const [key, { exercise, kg }] of today) {
      const before = best.get(key)
      if (before !== undefined && kg > before) broken.add(exercise)
      best.set(key, Math.max(before ?? 0, kg))
    }
    records.set(session.id, broken)
  }
  return records
}

/** Os sete dias da semana que começa em `firstDay`, com o nome dos treinos de cada um. */
export function trainedWeek(history: WorkoutSession[], firstDay: string, timeZone: string) {
  const names = new Map<string, string[]>()
  for (const session of history) {
    const day = localDateKey(new Date(session.started_at), timeZone)
    if (day >= firstDay) names.set(day, [session.name, ...(names.get(day) ?? [])])
  }
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(firstDay, i)
    return { day, names: names.get(day) ?? [] }
  })
}
