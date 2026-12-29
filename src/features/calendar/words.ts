import { addDays, daysBetween, shortDate, weekdayName, weekdayOf } from '@/lib/dates'
import { clockText, spanText } from '@/lib/duration'

import { type Clock, type DayWindow, freeMinutes } from './free'
import { busyMinutes, type DayItems } from './items'

const lower = (text: string) => text.toLocaleLowerCase('pt-BR')
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "2h40 livres", "1h livre". */
export const freeText = (minutes: number) => `${spanText(minutes)} livre${minutes === 60 ? '' : 's'}`
/** "1h45 marcadas", "45 min marcados". */
export const busyText = (minutes: number) =>
  `${spanText(minutes)} ${minutes < 60 ? 'marcados' : minutes === 60 ? 'marcada' : 'marcadas'}`

/** O número do letreiro, sempre com a hora: "7h40", "0h45", "0h". */
export const ledText = (minutes: number) =>
  `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`

/** "hoje", "amanhã", "quinta, 24" ou, noutro mês, "quinta, 14 jan". */
export function dayName(day: string, today: string): string {
  const diff = daysBetween(today, day)
  if (diff === 0) return 'hoje'
  if (diff === 1) return 'amanhã'
  if (diff === -1) return 'ontem'
  const sameMonth = day.slice(0, 7) === today.slice(0, 7)
  // O ano só ajuda quando está longe o bastante para confundir.
  const date = shortDate(day, Math.abs(diff) > 180 ? Number(today.slice(0, 4)) : undefined)
  return `${lower(weekdayName(day))}, ${sameMonth ? Number(day.slice(8)) : date}`
}

/** "hoje", "na quinta, 24", "no sábado, 26". */
export function onDay(day: string, today: string): string {
  const name = dayName(day, today)
  if (Math.abs(daysBetween(today, day)) < 2) return name
  return `${weekdayOf(day) % 6 === 0 ? 'no' : 'na'} ${name}`
}

/** "até as 22h", "até as 21h30", "até a meia-noite". */
const until = (minutes: number) =>
  minutes >= 1440 ? 'até a meia-noite' : `até ${minutes < 120 ? 'a' : 'as'} ${ledText(minutes)}`

export type Phrase = { led: string; title: string; note: string }

/** O cartão das horas livres em palavras: o dia escolhido e, hoje, o que vem agora. */
export function phraseOf({
  day,
  tomorrow,
  clock,
  window,
  empty,
}: {
  day: DayItems
  /** Os itens de amanhã, para fechar o dia de hoje. */
  tomorrow?: DayItems
  clock: Clock
  window: DayWindow
  /** Ainda não há nada em dia nenhum. */
  empty: boolean
}): Phrase {
  const when = onDay(day.day, clock.today)
  const appointments = day.timed.filter((item) => item.kind !== 'task').length
  if (day.day < clock.today) {
    const busy = Math.round(busyMinutes(day))
    return {
      led: ledText(busy),
      title: `${busy === 60 ? 'marcada' : 'marcadas'} ${when}`,
      note: appointments ? count(appointments, 'compromisso', 'compromissos') : 'Nada marcado.',
    }
  }
  const free = freeMinutes(day, clock, window)
  const open = day.timed.filter((item) => !item.done)
  const word = free === 60 ? 'livre' : 'livres'
  if (day.day > clock.today) {
    const [first] = open
    const what = appointments
      ? count(appointments, 'compromisso', 'compromissos')
      : count(open.length, 'tarefa com hora', 'tarefas com hora')
    return {
      led: ledText(free),
      title: `${word} ${when}`,
      note: first ? `${what}. Começa às ${clockText(first.start)}.` : 'Nada com hora marcada.',
    }
  }
  const now = open.find((item) => item.start <= clock.minutes && item.end > clock.minutes)
  const next = open.find((item) => item.start > clock.minutes)
  const early = tomorrow?.day === addDays(clock.today, 1) ? tomorrow.timed.find((i) => !i.done) : undefined
  let note = empty ? 'Nada marcado ainda.' : 'Nada mais marcado hoje.'
  if (now) note = `Agora: ${now.title}${now.kind === 'task' ? '' : `, até ${clockText(now.end % 1440)}`}.`
  else if (next) note = `${next.title} em ${spanText(next.start - clock.minutes)}.`
  else if (early) note = `Amanhã começa às ${clockText(early.start)}.`
  return {
    led: ledText(free),
    title: clock.minutes >= window.end ? `${word}. O dia fechou` : `${word} hoje, ${until(window.end)}`,
    note,
  }
}

const MONTHS = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
export const monthName = (day: string) => MONTHS.format(new Date(`${day}T00:00:00Z`))
const yearAfter = (day: string, today: string) =>
  day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`

/** O título da semana em duas partes: ["21 a 27", "dezembro"] ou ["28 dez a 3 jan", "2027"]. */
export function weekTitle(first: string, last: string, today: string): [string, string] {
  if (first.slice(0, 7) === last.slice(0, 7))
    return [
      `${Number(first.slice(8))} a ${Number(last.slice(8))}`,
      monthName(first) + yearAfter(first, today),
    ]
  return [`${shortDate(first)} a ${shortDate(last)}`, yearAfter(last, today).trim()]
}

/** "esta semana", "próxima" ou as datas: "4 a 10 jan". */
export function weekLabel(days: string[], today: string): string {
  const [first, last] = [days[0] as string, days[6] as string]
  if (first <= today && today <= last) return 'esta semana'
  const away = daysBetween(today, first)
  if (away > 0 && away <= 7) return 'próxima'
  return first.slice(0, 7) === last.slice(0, 7)
    ? `${Number(first.slice(8))} a ${shortDate(last)}`
    : `${shortDate(first)} a ${shortDate(last)}`
}
