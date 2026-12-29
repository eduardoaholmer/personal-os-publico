import { addDays, daysBetween, weekdayOf } from '@/lib/dates'

import { type Slot } from './logic'
import { type Nums } from './types'

const WEEKDAY = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const WEEKDAY_PLURAL = [
  'aos domingos',
  'às segundas',
  'às terças',
  'às quartas',
  'às quintas',
  'às sextas',
  'aos sábados',
]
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
export const dayNumber = (day: string) => Number(day.slice(8, 10))
export const monthOf = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1] ?? ''
export const weekday = (day: string) => WEEKDAY[weekdayOf(day)] ?? ''
const masculine = (day: string) => [0, 6].includes(weekdayOf(day))

/** "21 a 27", "28 dez a 3" e o mês do último dia. */
export const weekTitle = (start: string) => {
  const end = addDays(start, 6)
  const from = monthOf(start) === monthOf(end) ? '' : ` ${monthOf(start).slice(0, 3)}`
  return {
    days: `${dayNumber(start)}${from} a ${dayNumber(end)}`,
    month: monthOf(end),
    year: end.slice(0, 4),
  }
}

/** "hoje", "ontem", "na terça", "no sábado", "em 3/12". */
export function onDay(day: string, today: string): string {
  const ago = daysBetween(day, today)
  if (ago === 0) return 'hoje'
  if (ago === 1) return 'ontem'
  if (ago === -1) return 'amanhã'
  if (Math.abs(ago) < 7) return `${masculine(day) ? 'no' : 'na'} ${weekday(day)}`
  return `em ${dayNumber(day)}/${Number(day.slice(5, 7))}`
}

/** "para hoje", "para amanhã", "para quinta". */
export const forDay = (day: string, today: string) => {
  const ahead = daysBetween(today, day)
  return `para ${ahead <= 0 ? 'hoje' : ahead === 1 ? 'amanhã' : weekday(day)}`
}

/** "7:30". */
export const clock = (time: string) => time.replace(/^0/, '')

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Arredonda como o que fica guardado: primeiro uma casa, depois inteiro. */
export const rounded = (n: number) => Math.round(Math.round(n * 10) / 10)
export const whole = (n: number) => rounded(n).toLocaleString('pt-BR')

/** "58 g de proteína, 55 de carboidrato, 9 de gordura". */
export const macroText = ([, protein, carbs, fat]: Nums) =>
  `${whole(protein)} g de proteína, ${whole(carbs)} de carboidrato, ${whole(fat)} de gordura`

/** Nome da refeição no meio da frase: "almoço", "lanche da tarde". */
export const mealName = (slot: Slot) => slot.meal.name.charAt(0).toLowerCase() + slot.meal.name.slice(1)

/** "no almoço", "na ceia": as refeições têm o nome que a pessoa deu, então vale o jeito que ele termina. */
export const inMeal = (slot: Slot) =>
  `${/^\S*(?:a|ção)(?:\s|$)/.test(mealName(slot)) ? 'na' : 'no'} ${mealName(slot)}`

/** Quanto falta para uma hora de hoje: "em 40 min", "em 2 h", "agora". */
export function until(time: string, now: string): string {
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5))
  const left = minutes(time) - minutes(now)
  if (left <= 0) return 'agora'
  return left < 60 ? `em ${left} min` : `em ${Math.round(left / 60)} h`
}

/** "almoço de amanhã", "jantar de hoje", "café de sexta". */
export function mealOn(slot: Slot, today: string): string {
  const ahead = daysBetween(today, slot.day)
  const day = ahead === 0 ? 'hoje' : ahead === 1 ? 'amanhã' : ahead === -1 ? 'ontem' : weekday(slot.day)
  return `${mealName(slot)} de ${day}`
}

/** "no almoço de amanhã", "na ceia de sexta". */
export const atMeal = (slot: Slot, today: string) => `${inMeal(slot).slice(0, 2)} ${mealOn(slot, today)}`

export { MONTHS }
