import { daysBetween, relativeDayLabel, weekdayName } from '@/lib/dates'

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "hoje", "ontem", "há 4 dias". */
export function agoLabel(day: string, today: string): string {
  const days = daysBetween(day, today)
  return days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`
}

/** "Hoje", "Ontem", "Quarta" na última semana e, antes dela, "12 dez". */
export function dayTitle(day: string, today: string): string {
  const days = daysBetween(day, today)
  return days > 1 && days < 7 ? weekdayName(day) : relativeDayLabel(day, today)
}
