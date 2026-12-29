import { addDays, daysBetween, localDateKey, weekdayOf } from '@/lib/dates'
import { parseFrequency, scheduledOn } from '@/lib/frequency'

import { type Goal, type Habit, type HabitLog, type Pause } from './types'

/** Dia esquecido dá para marcar até uma semana depois. */
export const MARK_BACK_DAYS = 7

/** O que as contas precisam de um hábito: a regra e os dias feitos. */
export type HabitDays = Pick<Habit, 'frequency' | 'pauses' | 'starts_on'> & { done: ReadonlySet<string> }

/**
 * done: feito; missed: faltou; open: ainda dá para marcar; future: ainda vem;
 * paused: pausado; off: o hábito não pede este dia.
 */
export type DayState = 'done' | 'missed' | 'open' | 'future' | 'paused' | 'off'

export const canMark = (day: string, today: string) =>
  day <= today && daysBetween(day, today) <= MARK_BACK_DAYS

export const pausedOn = (pauses: Pause[], day: string) =>
  pauses.some((p) => day >= p.from && (p.to === null || day <= p.to))

export const openPause = (pauses: Pause[]) => pauses.find((p) => p.to === null)

/** Pausa a partir de hoje. Se hoje já foi feito, a partir de amanhã. */
export function pauseFrom(habit: HabitDays, today: string): Pause[] {
  if (openPause(habit.pauses)) return habit.pauses
  const from = habit.done.has(today) ? addDays(today, 1) : today
  // Retomou e pausou de novo no mesmo dia: continua a pausa anterior.
  const last = habit.pauses.find((p) => p.to === addDays(from, -1))
  if (last) return habit.pauses.map((p) => (p === last ? { ...p, to: null } : p))
  return [...habit.pauses, { from, to: null }]
}

/** Retoma hoje: a pausa acaba ontem, ou some se nem chegou a valer um dia. */
export function resumeOn(pauses: Pause[], today: string): Pause[] {
  return pauses
    .map((p) => (p.to === null ? { ...p, to: addDays(today, -1) } : p))
    .filter((p) => p.to === null || p.to >= p.from)
}

export function dayState(habit: HabitDays, day: string, today: string): DayState {
  if (habit.done.has(day)) return 'done'
  if (pausedOn(habit.pauses, day)) return 'paused'
  const frequency = parseFrequency(habit.frequency)
  if (!scheduledOn(frequency, day)) return 'off'
  if (day > today) return 'future'
  // Antes de o hábito existir não há falta, mas o que foi feito há pouco dá para marcar.
  if (day < habit.starts_on) return canMark(day, today) ? 'open' : 'off'
  if (day === today || frequency.kind === 'week') return 'open'
  return 'missed'
}

/** Os 7 dias da semana de `day`, começando no dia escolhido no perfil. */
export function weekOf(day: string, weekStart: number): string[] {
  const first = addDays(day, -((weekdayOf(day) - weekStart + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

/** "2 de 7": dias feitos na semana e quantos ela pede. */
export function weekCount(habit: HabitDays, week: string[]): { done: number; total: number } {
  const frequency = parseFrequency(habit.frequency)
  return {
    done: week.filter((day) => habit.done.has(day)).length,
    total:
      frequency.kind === 'week'
        ? frequency.times
        : week.filter((day) => habit.done.has(day) || scheduledOn(frequency, day)).length,
  }
}

/** Os treinos que a semana pede, pelo hábito que se marca com eles. Sem esse hábito, não há meta. */
export function workoutWeek(
  habits: Array<HabitDays & Pick<Habit, 'source'>>,
  today: string,
  weekStart: number,
): { done: number; total: number } | null {
  const habit = habits.find((h) => h.source === 'workouts' && !openPause(h.pauses))
  return habit ? weekCount(habit, weekOf(today, weekStart)) : null
}

/**
 * O hábito conta neste dia? Semana já cumprida libera os dias que sobram. Por semana, um dia que passou
 * não ficou devendo: a conta é da semana.
 */
export function asksOn(habit: HabitDays, day: string, today: string, weekStart: number): boolean {
  const state = dayState(habit, day, today)
  if (state === 'done') return true
  if (state === 'off' || state === 'paused') return false
  if (parseFrequency(habit.frequency).kind !== 'week') return true
  if (day < today) return false
  const { done, total } = weekCount(habit, weekOf(day, weekStart))
  return done < total
}

/** Os hábitos que contavam neste dia. O que ainda não existia só entra se foi marcado. */
export const askedList = <T extends HabitDays>(habits: T[], day: string, today: string, weekStart: number) =>
  habits.filter(
    (habit) => habit.done.has(day) || (day >= habit.starts_on && asksOn(habit, day, today, weekStart)),
  )

/** Quantos dos hábitos que contavam neste dia foram feitos. */
export function askedOn(habits: HabitDays[], day: string, today: string, weekStart: number) {
  const asked = askedList(habits, day, today, weekStart)
  return { done: asked.filter((habit) => habit.done.has(day)).length, total: asked.length }
}

/** Quantas vezes nesta semana até hoje, e na passada até o mesmo dia. */
export function weekTally(habits: HabitDays[], today: string, weekStart: number) {
  const days = weekOf(today, weekStart).filter((day) => day <= today)
  const count = (back: number) =>
    habits.reduce((sum, h) => sum + days.filter((day) => h.done.has(addDays(day, -back))).length, 0)
  return { now: count(0), before: count(7) }
}

/** A semana somada: as vezes feitas e as que os hábitos pediam. Dia pausado ou antes do começo não pede. */
export function askedWeek(habits: HabitDays[], week: string[]): { done: number; total: number } {
  let [done, total] = [0, 0]
  for (const habit of habits) {
    const frequency = parseFrequency(habit.frequency)
    const made = week.filter((day) => habit.done.has(day)).length
    const open = week.filter((day) => day >= habit.starts_on && !pausedOn(habit.pauses, day))
    const asked =
      frequency.kind === 'week'
        ? Math.min(frequency.times, open.length)
        : open.filter((day) => scheduledOn(frequency, day)).length
    done += made
    total += Math.max(made, asked)
  }
  return { done, total }
}

/**
 * Um trecho sem falta: do primeiro ao último dia dele e quanto vale. `live` é o que ainda cresce.
 * Por semana, cada semana cumprida vale um.
 */
export type Run = { from: string; to: string; count: number; live: boolean }

/** Hoje (ou esta semana) ainda por fazer não corta o trecho; dia pausado também não. */
export function runsOf(habit: HabitDays, today: string, weekStart: number): Run[] {
  const frequency = parseFrequency(habit.frequency)
  const first = firstDay(habit)
  const runs: Run[] = []
  const last = () => (runs.at(-1)?.live ? (runs.at(-1) as Run) : null)
  const grow = (from: string, to: string) => {
    const run = last()
    if (run) Object.assign(run, { to, count: run.count + 1 })
    else runs.push({ from, to, count: 1, live: true })
  }
  const cut = () => {
    const run = last()
    if (run) run.live = false
  }

  if (frequency.kind !== 'week') {
    for (let day = first; day <= today; day = addDays(day, 1)) {
      if (habit.done.has(day)) grow(day, day)
      else if (day !== today && scheduledOn(frequency, day) && !pausedOn(habit.pauses, day)) cut()
    }
    return runs
  }
  for (let start = weekOf(first, weekStart)[0] as string; start <= today; start = addDays(start, 7)) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    const made = week.filter((day) => habit.done.has(day))
    const thisWeek = week.includes(today)
    if (made.length >= frequency.times)
      grow(made[0] as string, thisWeek ? (made.at(-1) as string) : (week[6] as string))
    else if (thisWeek) {
      const run = last()
      if (run && made.length) run.to = made.at(-1) as string
    } else {
      const partial = habit.starts_on > start && week.includes(habit.starts_on)
      if (!partial && !week.some((day) => pausedOn(habit.pauses, day))) cut()
    }
  }
  return runs
}

/** O começo da história: o primeiro dia marcado pode ser de antes de o hábito existir. */
export const firstDay = (habit: HabitDays) =>
  [...habit.done].reduce((min, day) => (day < min ? day : min), habit.starts_on)

export type Streak = {
  current: number
  best: number
  /** O último dia da melhor sequência; a mais nova, se empatar. */
  bestOn: string | null
  unit: 'day' | 'time' | 'week'
}

/** Sequência atual e a melhor. Todo dia e dias escolhidos contam dias; por semana, semanas cumpridas. */
export function streakOf(habit: HabitDays, today: string, weekStart: number): Streak {
  const runs = runsOf(habit, today, weekStart)
  const best = runs.reduce<Run | null>((top, run) => (run.count >= (top?.count ?? 0) ? run : top), null)
  const kind = parseFrequency(habit.frequency).kind
  return {
    current: runs.find((run) => run.live)?.count ?? 0,
    best: best?.count ?? 0,
    bestOn: best?.to ?? null,
    unit: kind === 'daily' ? 'day' : kind === 'days' ? 'time' : 'week',
  }
}

const UNITS = { day: ['dia', 'dias'], time: ['vez', 'vezes'], week: ['semana', 'semanas'] } as const

/** "dia", "vezes", "semanas"… */
export const unitWord = (count: number, unit: Streak['unit']) => UNITS[unit][count === 1 ? 0 : 1]

/** O que vem depois do número: "dias seguidos", "semana seguida"… */
export const streakUnit = (count: number, unit: Streak['unit']) =>
  `${unitWord(count, unit)} seguid${unit === 'day' ? 'o' : 'a'}${count === 1 ? '' : 's'}`

const ON_WEEKDAY = ['no domingo', 'na segunda', 'na terça', 'na quarta', 'na quinta', 'na sexta', 'no sábado']
/** "na segunda", "no sábado". */
export const onWeekday = (weekday: number) => ON_WEEKDAY[weekday] as string

/** "12 dias seguidos", "Recomeça na quarta", "Faltam 2 nesta semana" ou "Pausado desde…". */
export function streakText(habit: HabitDays, today: string, weekStart: number): string {
  if (pausedOn(habit.pauses, today)) return 'Pausado'
  const { current, unit } = streakOf(habit, today, weekStart)
  if (current > 0) return `${current} ${streakUnit(current, unit)}`
  const frequency = parseFrequency(habit.frequency)
  if (frequency.kind === 'week') {
    const left = frequency.times - weekCount(habit, weekOf(today, weekStart)).done
    return `${left === 1 ? 'Falta 1' : `Faltam ${left}`} nesta semana`
  }
  const verb = habit.done.size ? 'Recomeça' : 'Começa'
  const next = Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((d) => scheduledOn(frequency, d))
  if (next === undefined || next === today) return `${verb} hoje`
  return `${verb} ${onWeekday(weekdayOf(next))}`
}

const RATED_WEEKS = 12
/** Menos que isto é pouco para falar de um dia da semana. */
const MIN_RATED = 4

export type WeekdayRate = { weekday: number; done: number; total: number }

/** Cada dia da semana nas últimas 12 semanas: quantas vezes caiu e quantas foi feito. */
export function weekdayRates(habit: HabitDays, today: string, weekStart: number) {
  const back = addDays(today, 1 - RATED_WEEKS * 7)
  const from = habit.starts_on > back ? habit.starts_on : back
  const rates: WeekdayRate[] = weekOf(today, weekStart).map((day) => ({
    weekday: weekdayOf(day),
    done: 0,
    total: 0,
  }))
  for (let day = from; day <= today; day = addDays(day, 1)) {
    const rate = rates[(weekdayOf(day) - weekStart + 7) % 7] as WeekdayRate
    const state = dayState(habit, day, today)
    if (state === 'done') rate.done += 1
    // Hoje ainda por fazer não conta contra o dia da semana.
    if (state === 'done' || state === 'missed' || (state === 'open' && day !== today)) rate.total += 1
  }
  return { rates, weeks: Math.min(RATED_WEEKS, Math.ceil((daysBetween(from, today) + 1) / 7)) }
}

/**
 * O que os dias da semana dizem: o que mais escapa, ou os de costume no hábito por semana. `even`
 * quando nenhum pesa mais, e nulo enquanto há pouca história.
 */
export function weekdayPattern(
  habit: HabitDays,
  rates: WeekdayRate[],
): { kind: 'worst' | 'usual'; weekdays: number[] } | { kind: 'even' } | null {
  const enough = rates.filter((r) => r.total >= MIN_RATED)
  if (!enough.length) return null
  const frequency = parseFrequency(habit.frequency)
  if (frequency.kind === 'week') {
    const top = new Set([...enough].sort((a, b) => b.done - a.done).slice(0, frequency.times))
    const usual = enough.filter((r) => top.has(r) && r.done > 0)
    return usual.length ? { kind: 'usual', weekdays: usual.map((r) => r.weekday) } : null
  }
  const worst = enough.reduce((low, r) => (r.done / r.total < low.done / low.total ? r : low))
  // Um dia só não se compara com nada.
  if (enough.length < 2) return null
  if (worst.done / worst.total >= 0.85) return { kind: 'even' }
  return { kind: 'worst', weekdays: [worst.weekday] }
}

// Registros -----------------------------------------------------------------------

/** Dias marcados de cada hábito. Dois registros do mesmo dia (dois aparelhos) são um dia só. */
export function daysByHabit(logs: Pick<HabitLog, 'habit_id' | 'day' | 'deleted_at'>[]) {
  const out = new Map<string, Set<string>>()
  for (const log of logs) {
    if (log.deleted_at) continue
    const days = out.get(log.habit_id)
    if (days) days.add(log.day)
    else out.set(log.habit_id, new Set([log.day]))
  }
  return out
}

// Metas ---------------------------------------------------------------------------

export type GoalFacts = {
  /** Dias feitos de um hábito, inclusive de um já apagado. */
  habitDays: (habitId: string) => ReadonlySet<string>
  /** Dia de cada treino terminado (dois no mesmo dia aparecem duas vezes). */
  workoutDays: string[]
  tasks: {
    project_id: string | null
    parent_id: string | null
    completed_at: string | null
    deleted_at: string | null
  }[]
  timeZone: string
}

/** Quanto da meta já foi feito, contado dos registros dentro do período. */
export function goalCount(goal: Goal, facts: GoalFacts): number {
  const inPeriod = (day: string) => day >= goal.starts_on && (goal.ends_on === null || day <= goal.ends_on)
  if (goal.source === 'workouts') return facts.workoutDays.filter(inPeriod).length
  if (goal.source === 'habit') return [...facts.habitDays(goal.habit_id ?? '')].filter(inPeriod).length
  return facts.tasks.filter(
    (t) =>
      t.project_id === goal.project_id &&
      !t.parent_id &&
      !t.deleted_at &&
      t.completed_at !== null &&
      inPeriod(localDateKey(new Date(t.completed_at), facts.timeZone)),
  ).length
}

export type GoalPace = {
  /** Onde a meta estaria indo sempre no mesmo passo. */
  expected: number
  /** Positivo está à frente; negativo, atrás. */
  ahead: number
  /** Dias que ainda restam, com hoje. */
  daysLeft: number
}

/** O ritmo de uma meta com data para acabar, enquanto o período corre. O dia de hoje ainda não é cobrado. */
export function goalPace(
  goal: Pick<Goal, 'target' | 'starts_on' | 'ends_on'>,
  count: number,
  today: string,
): GoalPace | null {
  if (!goal.ends_on || today < goal.starts_on || today > goal.ends_on) return null
  const days = daysBetween(goal.starts_on, goal.ends_on) + 1
  const expected = Math.round((goal.target * daysBetween(goal.starts_on, today)) / days)
  return { expected, ahead: count - expected, daysLeft: daysBetween(today, goal.ends_on) + 1 }
}
