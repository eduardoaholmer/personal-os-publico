import { localDateKey } from '@/lib/dates'
import { normalize } from '@/lib/parse-capture'

import { type Entry, type Exercise, type Workout, type WorkoutSession } from './types'

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** "22 kg", "42,5 kg" ou "sem carga". */
export const kgLabel = (kg: number) => (kg > 0 ? `${number.format(kg)} kg` : 'sem carga')
export const formatNumber = (value: number) => number.format(value)

/** Cronômetro: "18:42"; depois de uma hora, "1:02:07". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(total % 60)}` : `${m}:${pad(total % 60)}`
}

/** "52 min", "1 h 05 min". */
export function durationLabel(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
}

/** "3 × 10 · 22 kg". */
export const planLabel = (e: Pick<Exercise, 'sets' | 'reps' | 'kg'>) =>
  `${e.sets} × ${e.reps} · ${kgLabel(e.kg)}`

export const volumeOf = (entries: Entry[]) => entries.reduce((sum, e) => sum + e.reps * e.kg, 0)

const byNumber = (a: Entry, b: Entry) => a.n - b.n

/** O mesmo exercício em fichas diferentes é um só no histórico: vale o id ou o nome. */
export const isOf = (exercise: Pick<Exercise, 'id' | 'name'>) => {
  const own = normalize(exercise.name.trim())
  return (id: string, name: string) => id === exercise.id || normalize(name.trim()) === own
}

/** "3 × 10 · 20 kg" quando as séries foram iguais; senão "10, 10, 8 reps · 20 a 22 kg". */
export function setsLabel(entries: Entry[]): string {
  const sets = [...entries].sort(byNumber)
  const reps = sets.map((e) => e.reps)
  const kgs = sets.map((e) => e.kg)
  const [min, max] = [Math.min(...kgs), Math.max(...kgs)]
  const load = min === max ? kgLabel(max) : `${number.format(min)} a ${kgLabel(max)}`
  return new Set(reps).size === 1
    ? `${sets.length} × ${reps[0]} · ${load}`
    : `${reps.join(', ')} reps · ${load}`
}

// Treino em andamento ------------------------------------------------------------

export const entriesOf = (session: WorkoutSession, exerciseId: string) =>
  session.entries.filter((e) => e.exercise === exerciseId).sort(byNumber)

/** Próxima série por fazer, ou null com o exercício completo. */
export function nextSet(session: WorkoutSession, exercise: Exercise): number | null {
  const done = new Set(entriesOf(session, exercise.id).map((e) => e.n))
  for (let n = 1; n <= exercise.sets; n++) if (!done.has(n)) return n
  return null
}

export const isDone = (session: WorkoutSession, exercise: Exercise) => nextSet(session, exercise) === null

/** Depois de `from` (dando a volta), o próximo exercício com série por fazer. */
export function nextExercise(session: WorkoutSession, from?: string): Exercise | undefined {
  const start = session.plan.findIndex((e) => e.id === from) + 1
  return [...session.plan.slice(start), ...session.plan.slice(0, start)].find(
    (e) => e.id !== from && !isDone(session, e),
  )
}

/** Valores que a série já abre: os dela, se feita; senão a carga da série anterior ou da ficha. */
export function suggestion(session: WorkoutSession, exercise: Exercise, n: number) {
  const entries = entriesOf(session, exercise.id)
  const own = entries.find((e) => e.n === n)
  if (own) return { reps: own.reps, kg: own.kg }
  const before = entries.filter((e) => e.n < n).at(-1)
  return { reps: exercise.reps, kg: before?.kg ?? exercise.kg }
}

/** As séries com esta gravada (de novo, se ela já existia: o horário original fica). */
export function withEntry(entries: Entry[], entry: Entry): Entry[] {
  const old = entries.find((e) => e.exercise === entry.exercise && e.n === entry.n)
  const saved = old ? { ...entry, at: old.at } : entry
  return [...entries.filter((e) => e !== old), saved]
}

/** Fim do descanso depois da última série feita, ou null se não há o que esperar. */
export function restUntil(session: WorkoutSession): { key: string; endsAt: number; seconds: number } | null {
  const last = session.entries.reduce<Entry | null>((a, e) => (!a || e.at > a.at ? e : a), null)
  const exercise = session.plan.find((e) => e.id === last?.exercise)
  if (!last || !exercise || exercise.rest === 0) return null
  if (session.plan.every((e) => isDone(session, e))) return null
  return { key: last.at, endsAt: Date.parse(last.at) + exercise.rest * 1000, seconds: exercise.rest }
}

/** Esqueceu de encerrar: o treino acabou na última série, não quando a pessoa lembrou. */
export function finishTime(session: WorkoutSession, now: Date): string {
  const last = session.entries.reduce((max, e) => (e.at > max ? e.at : max), session.started_at)
  const forgotten = now.getTime() - Date.parse(last) > 45 * 60_000
  const at = forgotten ? last : now.toISOString()
  return at < session.started_at ? session.started_at : at
}

/** A ficha passa a pedir a maior carga feita em cada exercício. */
export function withLoads(exercises: Exercise[], entries: Entry[]): Exercise[] {
  return exercises.map((exercise) => {
    const done = entries.filter((e) => e.exercise === exercise.id && e.reps > 0)
    return done.length ? { ...exercise, kg: Math.max(...done.map((e) => e.kg)) } : exercise
  })
}

// Histórico ----------------------------------------------------------------------

export const finishedSessions = (sessions: WorkoutSession[]) =>
  sessions.filter((s) => s.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at))

export const runningSession = (sessions: WorkoutSession[]) =>
  sessions.filter((s) => !s.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at))[0]

/** A próxima ficha do rodízio: a que vem depois da última feita. */
export function nextWorkout(workouts: Workout[], sessions: WorkoutSession[]): Workout | undefined {
  const last = finishedSessions(sessions).find((s) => workouts.some((w) => w.id === s.workout_id))
  const index = workouts.findIndex((w) => w.id === last?.workout_id)
  return workouts[(index + 1) % workouts.length]
}

/** Minutos: a média dos últimos três treinos desta ficha ou uma estimativa pelas séries. */
export function expectedMinutes(workout: Workout, sessions: WorkoutSession[]): number {
  const past = finishedSessions(sessions)
    .filter((s) => s.workout_id === workout.id)
    .slice(0, 3)
    .map((s) => Date.parse(s.finished_at as string) - Date.parse(s.started_at))
  const ms = past.length
    ? past.reduce((a, b) => a + b, 0) / past.length
    : workout.exercises.reduce((sum, e) => sum + e.sets * (45 + e.rest) * 1000, 0)
  return Math.max(5, Math.round(ms / 300_000) * 5)
}

/** Treinos encerrados na semana (segunda a domingo ou como no perfil) do dia `today`. */
export function doneSince(sessions: WorkoutSession[], firstDay: string, timeZone: string): number {
  return finishedSessions(sessions).filter((s) => localDateKey(new Date(s.started_at), timeZone) >= firstDay)
    .length
}
