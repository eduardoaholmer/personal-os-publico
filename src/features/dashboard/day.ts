import { clockText, spanText } from '@/lib/duration'

/** O dia numa régua: o que passou, o que é agora e o que vem. Tudo em minutos desde a meia-noite. */
export type Timing = {
  key: string
  title: string
  kind: 'event' | 'google' | 'task' | 'meal'
  start: number
  /** Pode passar da meia-noite. Tarefa e refeição não têm fim de verdade: valem meia hora. */
  end: number
  done: boolean
}
/** `late` é a tarefa cujo horário passou sem ela ser feita. */
export type Moment = 'past' | 'late' | 'now' | 'ahead'

const DAY = 1440
export const POINT_MINUTES = 30
/** Um evento deste tamanho é pano de fundo ("Trabalho"): o que há dentro dele vem antes. */
const BACKGROUND_MINUTES = 240

const isPoint = ({ kind }: Timing) => kind === 'task' || kind === 'meal'
const isBackground = (item: Timing) => !isPoint(item) && item.end - item.start >= BACKGROUND_MINUTES

export function momentOf(item: Timing, now: number): Moment {
  if (item.done) return 'past'
  if (now >= item.end) return item.kind === 'task' ? 'late' : 'past'
  return now >= item.start ? 'now' : 'ahead'
}

/** `due`: chegou a hora de uma tarefa ou refeição. `minutes` é quanto falta para acabar ou começar. */
export type Focus<T> = { item: T; state: 'now' | 'due' | 'ahead'; minutes: number }

/** O que o "Agora" mostra: o que está acontecendo ou, sem nada, a próxima coisa com hora. */
export function focusOf<T extends Timing>(items: T[], now: number): Focus<T> | null {
  const live = items.filter((item) => momentOf(item, now) === 'now').sort((a, b) => b.start - a.start)
  const doing = live.find((item) => !isBackground(item))
  if (doing)
    return isPoint(doing)
      ? { item: doing, state: 'due', minutes: 0 }
      : { item: doing, state: 'now', minutes: doing.end - now }
  const [behind] = live
  const [next] = items
    .filter((item) => momentOf(item, now) === 'ahead' && (!behind || item.start < behind.end))
    .sort((a, b) => a.start - b.start || a.end - b.end)
  if (next) return { item: next, state: 'ahead', minutes: next.start - now }
  return behind ? { item: behind, state: 'now', minutes: behind.end - now } : null
}

// Textos --------------------------------------------------------------------------------

/** O horário de parede, mesmo depois da meia-noite. */
export const hourText = (minutes: number) => clockText(minutes % DAY)

export function kickerOf({ item, state, minutes }: Focus<Timing>): string {
  if (state === 'due') return `Chegou a hora, ${hourText(item.start)}`
  if (state === 'ahead') return `A seguir, em ${spanText(minutes)}`
  const one = minutes === 1 || (minutes >= 60 && minutes < 120)
  return `Agora. ${one ? 'Falta' : 'Faltam'} ${spanText(minutes)} para acabar`
}

// Régua ---------------------------------------------------------------------------------

/** A régua vai das 6h à meia-noite e abre mais cedo quando o dia começa antes. */
export const rulerStart = (items: Timing[], now: number) =>
  Math.min(6, ...[now, ...items.map((item) => item.start)].map((m) => Math.floor(Math.max(0, m) / 60))) * 60

/** O lugar de um horário na régua, de 0 a 1. */
export const placeOf = (minutes: number, from: number) =>
  (Math.min(DAY, Math.max(from, minutes)) - from) / (DAY - from)

const TICK = 15
export type Tick = { hour: boolean; past: boolean; busy: boolean }
/** Um traço a cada quinze minutos. */
export const ticksOf = (items: Timing[], now: number, from: number): Tick[] =>
  Array.from({ length: (DAY - from) / TICK + 1 }, (_, i) => {
    const at = from + i * TICK
    return {
      hour: at % 60 === 0,
      past: at <= now,
      busy: items.some(
        (item) => (at <= now || !item.done) && at >= item.start && at < Math.max(item.end, item.start + TICK),
      ),
    }
  })

/** Largura em que as etiquetas deixam de caber em cima da régua. */
const NARROW = 560
/** As horas escritas embaixo. A que encosta no ponteiro some, porque ele já traz a hora. */
export function hourMarks(now: number, from: number, width: number): number[] {
  const step = width < NARROW ? 4 : 2
  const near = width ? (30 / width) * (DAY - from) + 12 : 45
  const marks = [24]
  for (let hour = from / 60; hour < 24 - step / 2; hour += step) marks.push(hour)
  return marks.filter((hour) => Math.abs(hour * 60 - now) > near).sort((a, b) => a - b)
}

const GAP = 8
const MAX_LABEL = 260
export const MAX_LANES = 3
/** "!" no que passou da hora e "✓" no que já foi feito: a situação nunca fica só na cor. */
export const markOf = (item: Timing, now: number) =>
  item.done ? '✓' : momentOf(item, now) === 'late' ? '!' : ''

/** Uma estimativa folgada: se o texto passar dela, a etiqueta corta com reticências. */
function labelWidth(item: Timing, now: number, short: boolean) {
  const hour = hourText(item.start).length * 8 + (markOf(item, now) ? 13 : 0)
  return Math.min(MAX_LABEL, hour + (short ? 26 : 36 + item.title.length * 7.3))
}

export type Label<T> = { item: T; lane: number; left: number; width: number; short: boolean }

/** Cada etiqueta na linha mais baixa em que não encosta em outra. */
function lanes<T extends Timing>(items: T[], now: number, from: number, width: number, shorten: boolean) {
  const taken: Array<Array<[number, number]>> = []
  return [...items]
    .sort((a, b) => b.start - a.start)
    .map((item): Label<T> => {
      const short = shorten && momentOf(item, now) === 'past'
      const size = labelWidth(item, now, short)
      const left = Math.max(0, Math.min(placeOf(item.start, from) * width, width - size))
      let lane = 0
      while (taken[lane]?.some(([a, b]) => left < b + GAP && left + size > a - GAP)) lane += 1
      ;(taken[lane] ??= []).push([left, left + size])
      return { item, lane, left, width: size, short }
    })
    .reverse()
}

/**
 * As etiquetas em cima da régua, em até três linhas. Dia cheio: primeiro o que passou vira só a hora;
 * se ainda assim não couber, ou se a tela for estreita, devolve nulo e o dia vira lista.
 */
export function labelsOf<T extends Timing>(items: T[], now: number, from: number, width: number) {
  if (width < NARROW) return null
  for (const shorten of [false, true]) {
    const labels = lanes(items, now, from, width, shorten)
    const count = Math.max(1, ...labels.map(({ lane }) => lane + 1))
    if (count <= MAX_LANES) return { labels, count }
  }
  return null
}
