import { addDays, daysBetween, localParts, relativeDayLabel, shortDate, weekdayOf } from '@/lib/dates'

import { type Pace } from './logic'

const pad = (n: number) => String(n).padStart(2, '0')

/** "2h34", "6h", "45 min" ou "menos de 1 min". */
export function hours(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return ms > 0 ? 'menos de 1 min' : '0 min'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)}h${minutes % 60 ? pad(minutes % 60) : ''}`
}

/** Soma comprida, em horas cheias: "147 horas". Abaixo de dez, com os minutos. */
export function roughHours(ms: number): string {
  return ms < 10 * 3_600_000 ? hours(ms) : `${Math.round(ms / 3_600_000)} horas`
}

/** "Falta 1h20", "Faltam 26 min", "Faltam 2h". */
export function missing(ms: number): { verb: string; time: string } {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  return {
    verb: minutes === 1 || (minutes >= 60 && minutes < 120) ? 'Falta' : 'Faltam',
    time: hours(minutes * 60_000),
  }
}

/** Horas e minutos para o letreiro: "2:10". */
export function hoursClock(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`
}

/** O cronômetro: "24:10" e, depois da primeira hora, "1:04:10". */
export function timer(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const tail = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
  return seconds < 3600
    ? `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`
    : `${Math.floor(seconds / 3600)}:${tail}`
}

export const lessonsOf = (n: number) => `${n} ${n === 1 ? 'aula' : 'aulas'}`
export const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
export const SHORT_MONTHS = MONTHS.map((month) => month.slice(0, 3))

export const weekdayShort = (day: string) => SHORT[weekdayOf(day)] as string
export const weekdayLong = (day: string) => WEEKDAYS[weekdayOf(day)] as string
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** "19:00" e "9:00", como a pessoa fala. */
export function clockOf(at: number, timeZone: string): string {
  const { hour, minute } = localParts(new Date(at), timeZone)
  return `${hour}:${pad(minute)}`
}

/** Quando é o bloco: "hoje", "amanhã", "quinta" ou "8 jan". */
export function blockDay(day: string, today: string): string {
  const ahead = daysBetween(today, day)
  if (ahead === 0) return 'hoje'
  if (ahead === 1) return 'amanhã'
  return ahead < 7 ? weekdayLong(day) : dateSoon(day, today)
}

/** "12 jan"; o ano só aparece quando passa de onze meses. */
export const dateSoon = (day: string, today: string) =>
  shortDate(day, daysBetween(today, day) < 335 ? Number(day.slice(0, 4)) : Number(today.slice(0, 4)))

/** Quanto falta: "hoje", "amanhã", "em 20 dias". */
export function inDays(day: string, today: string): string {
  const ahead = daysBetween(today, day)
  return ahead === 0 ? 'hoje' : ahead === 1 ? 'amanhã' : `em ${ahead} dias`
}

/** Um dia que já foi: "hoje", "ontem" ou "18 dez". */
export const pastDay = (day: string, today: string) => relativeDayLabel(day, today).toLocaleLowerCase('pt-BR')

/** "21 a 27 dez" ou "28 dez a 3 jan". */
export function weekTitle(first: string): string {
  const last = addDays(first, 6)
  return `${first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : shortDate(first)} a ${shortDate(last)}`
}

/** "4 aulas por semana" ou, abaixo de uma, "2 aulas em 4 semanas". */
export function paceText({ lessons, weeks, perWeek }: Pace): string {
  if (perWeek >= 1) return `${lessonsOf(Math.round(perWeek))} por semana`
  return `${lessonsOf(lessons)} em ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
}

/** "termina este mês", "termina em janeiro" ou, passando de um ano, "termina em março de 2028". */
export function forecastText(day: string, today: string): string {
  if (day.slice(0, 7) === today.slice(0, 7)) return 'termina este mês'
  const months = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7))
  const month = MONTHS[Number(day.slice(5, 7)) - 1]
  return `termina em ${month}${months(day) - months(today) >= 12 ? ` de ${day.slice(0, 4)}` : ''}`
}
