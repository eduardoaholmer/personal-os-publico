import { dueDay, isLate, type Task } from '@/features/tasks'
import { addDays, daysBetween, localDateKey, weekdayOf } from '@/lib/dates'

import { type Clock, type ProjectView } from './overview'
import { type Milestone } from './types'

/**
 * A estrada do roadmap. Ela é larga onde há muita tarefa junta e estreita onde não há nenhuma: a
 * largura vem dos dias em que as tarefas foram feitas ou vencem.
 */
export type Road = { from: string; to: string; days: number }

/** Mais longe que isto, os dias ficariam finos demais: os cartões embaixo contam o resto. */
const MOST_BACK = 120
const MOST_AHEAD = 180

/** O dia de um marco: quando foi concluído ou, aberto, a data dele. */
export const milestoneDay = (m: Milestone, timeZone: string): string | null =>
  m.completed_at ? localDateKey(new Date(m.completed_at), timeZone) : m.due_on

const taskDay = (task: Task, timeZone: string): string | null =>
  task.completed_at ? localDateKey(new Date(task.completed_at), timeZone) : dueDay(task, timeZone)

/** De quando a quando: do primeiro passo dado ao último marcado, com uma folga nas pontas. */
export function roadOf(
  { milestones, tasks }: ProjectView,
  /** Outros dias que precisam aparecer: o do ritmo e os das decisões. */
  others: (string | null)[],
  { today, timeZone }: Clock,
): Road {
  const days = [
    ...milestones.map((m) => milestoneDay(m, timeZone)),
    ...tasks.map((t) => taskDay(t, timeZone)),
    ...others,
  ].filter((day): day is string => day !== null)
  const near = days.map((day) => daysBetween(today, day)).filter((d) => d >= -MOST_BACK && d <= MOST_AHEAD)
  const first = Math.min(-7, ...near) - 2
  const last = Math.max(10, ...near) + 2
  return { from: addDays(today, first), to: addDays(today, last), days: last - first }
}

/** Onde o dia cai, de 0 a 100. */
export const onRoad = (road: Road, day: string): number => (daysBetween(road.from, day) / road.days) * 100

const inside = (road: Road, day: string) => day >= road.from && day <= road.to

/** O dia para onde vai um marco arrastado `dx` numa estrada de `width`: de hoje até o fim dela. */
export function roadDay(road: Road, from: string, dx: number, width: number, today: string): string {
  const day = addDays(from, width > 0 ? Math.round((dx / width) * road.days) : 0)
  return day < today ? today : day > road.to ? road.to : day
}

// A forma ------------------------------------------------------------------------------

const NARROW = 10
const SWELL = 52

/** Meia largura da estrada em `at` (dias desde o começo). Cresce com as tarefas em volta e satura. */
export const halfAt = (stops: number[], at: number): number =>
  NARROW + SWELL * (1 - Math.exp(-stops.reduce((sum, s) => sum + 0.3 * Math.exp(-((at - s) ** 2) / 3.6), 0)))

/** O contorno, com x de 0 a 1000. */
export function roadShape(stops: number[], days: number, axis: number): string {
  // Três pontos por dia deixam a curva lisa; numa estrada longa, um por dia basta.
  const per = days > 100 ? 1 : 3
  const points = Array.from({ length: days * per + 1 }, (_, i) => i / per).map((at) => ({
    x: ((at / days) * 1000).toFixed(1),
    half: halfAt(stops, at),
  }))
  const edge = (side: 1 | -1) => points.map(({ x, half }) => `${x} ${(axis + side * half).toFixed(1)}`)
  return `M${edge(-1).join('L')}L${edge(1).reverse().join('L')}Z`
}

// As tarefas ---------------------------------------------------------------------------

export type Mark = {
  id: string
  title: string
  milestone: string | null
  day: string
  left: number
  /** Distância do meio da estrada, em px. */
  y: number
  height: number
  kind: 'done' | 'open' | 'late'
}

/** Mais que isto no mesmo dia vira borrão: o quadro é quem conta. */
const MOST_SAME_DAY = 14
const STACK = 112
const STEP = 19

/** Um traço por tarefa, empilhados no dia: a feita quando terminou, a aberta no prazo. */
export function marksOf(tasks: Task[], road: Road, { now, timeZone }: Clock): Mark[] {
  const byDay = new Map<string, Task[]>()
  for (const task of tasks) {
    const day = taskDay(task, timeZone)
    if (day && inside(road, day)) byDay.set(day, [...(byDay.get(day) ?? []), task])
  }
  return [...byDay].flatMap(([day, list]) => {
    const shown = list.slice(0, MOST_SAME_DAY)
    const step = Math.min(STEP, STACK / shown.length)
    return shown.map((task, i) => ({
      id: task.id,
      title: task.title,
      milestone: task.milestone_id,
      day,
      left: onRoad(road, day),
      y: (i - (shown.length - 1) / 2) * step,
      height: Math.min(15, step - 4),
      kind: task.completed_at ? 'done' : isLate(task, now, timeZone) ? 'late' : 'open',
    }))
  })
}

/** Largura de "28 dez", com respiro. */
const LABEL = 58

/** As segundas que ganham data embaixo, sem encostar em "hoje" nem uma na outra. */
export function weekMarks(road: Road, today: string, width: number): { day: string; left: number }[] {
  const perDay = width / road.days
  const mondays = Array.from({ length: road.days + 1 }, (_, i) => addDays(road.from, i)).filter(
    (day) => weekdayOf(day) === 1,
  )
  const step = perDay ? Math.max(1, Math.ceil(LABEL / (perDay * 7))) : 1
  return mondays
    .filter((_, i) => i % step === 0)
    .map((day) => ({ day, left: onRoad(road, day) }))
    .filter(
      ({ day, left }) => left > 1.5 && left < 98.5 && Math.abs(daysBetween(today, day)) * perDay > LABEL - 12,
    )
}

// As decisões --------------------------------------------------------------------------

/** `toLeft`: perto da ponta direita, o nome vai para o outro lado da linha. */
export type Fork = { id: string; x: number; level: number; width: number; toLeft: boolean }
export const FORK_LEVELS = 3
const GAP = 14
const WIDEST = 270
/** Menos que isto e o nome vira só reticências. */
const LEAST = 84

const spanOf = ({ x, width, toLeft }: Omit<Fork, 'id' | 'level'>): [number, number] =>
  toLeft ? [x - width, x] : [x, x + width]

/** A linha em `x` passa ao lado do nome. O nome começa um pouco depois da linha dele mesmo. */
function passesBy(x: number, fork: Omit<Fork, 'id'>): boolean {
  const [from, to] = spanOf(fork)
  return fork.toLeft ? x <= from - GAP || x >= to : x <= from || x >= to + GAP
}

/** Cabe ali sem encostar em outro nome e sem que a linha de um passe pelo nome do outro. */
function isClear(fork: Omit<Fork, 'id'>, placed: Fork[]): boolean {
  const [from, to] = spanOf(fork)
  return placed.every((other) => {
    const [a, b] = spanOf(other)
    if (other.level === fork.level) return to + GAP <= a || from >= b + GAP
    return other.level > fork.level ? passesBy(other.x, fork) : passesBy(fork.x, other)
  })
}

/**
 * Cada decisão pendura o nome embaixo do dia dela, em até três andares. Vai da direita para a esquerda:
 * quem vem antes desce mais. Sem lugar, o nome encurta; se nem assim couber, ela fica fora.
 */
export function placeForks(
  items: { id: string; x: number; width: number; open?: boolean }[],
  width: number,
): Fork[] {
  const placed: Fork[] = []
  // As que faltam decidir escolhem o lugar primeiro: são as que não podem ficar fora.
  const order = [...items].sort((a, b) => Number(b.open ?? false) - Number(a.open ?? false) || b.x - a.x)
  for (const { id, x, width: natural } of order) {
    const wanted = Math.max(LEAST, Math.min(natural, WIDEST))
    const toLeft = width - x < wanted && x >= wanted
    // Encurta só até onde precisa: a largura inteira, ou o que cabe antes de cada vizinha.
    const room = placed.flatMap((other) =>
      [other.x, ...spanOf(other)].map((edge) => Math.floor(Math.abs(edge - x) - GAP)),
    )
    const widths = [wanted, ...room.filter((w) => w >= LEAST && w < wanted), LEAST].sort((a, b) => b - a)
    const spot = widths
      .flatMap((w) => Array.from({ length: FORK_LEVELS }, (_, level) => ({ x, level, width: w, toLeft })))
      .find((fork) => isClear(fork, placed))
    if (spot) placed.push({ id, ...spot })
  }
  return placed
}

/** Quanto um nome ocupa, sem medir na tela: basta para reservar o lugar, e o que sobrar encurta. */
export const forkWidth = (lead: string, name: string): number =>
  26 + Math.max(lead.length * 6.6, name.length * 7.5)

// Em pé, no celular ----------------------------------------------------------------------

/** Um degrau por tarefa. Acima disto a escada fica comprida demais: guarda a proporção. */
const MOST_RUNGS = 14

/** Os degraus de um marco: as feitas primeiro, depois as que faltam na ordem do prazo. */
export function rungsOf(tasks: Task[], { now, timeZone }: Clock): Mark['kind'][] {
  const rank = { done: 0, late: 1, open: 2 }
  const kinds = tasks
    .map((task): Mark['kind'] => (task.completed_at ? 'done' : isLate(task, now, timeZone) ? 'late' : 'open'))
    .sort((a, b) => rank[a] - rank[b])
  if (kinds.length <= MOST_RUNGS) return kinds
  return Array.from(
    { length: MOST_RUNGS },
    (_, i) => kinds[Math.floor((i / MOST_RUNGS) * kinds.length)] as Mark['kind'],
  )
}
