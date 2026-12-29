import { relativeDayLabel, weekdayName } from '@/lib/dates'

import { type DayState } from './logic'

export const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const WEEKDAY_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export const SPOKEN: Record<DayState, string> = {
  done: 'feito',
  missed: 'faltou',
  open: 'por fazer',
  future: 'ainda vem',
  paused: 'pausado',
  off: 'dia livre',
}

const lower = (text: string) => text.toLocaleLowerCase('pt-BR')

/** Nome do dia de um hábito para o leitor de tela: "Ler, hoje: por fazer". */
export const markLabel = (name: string, day: string, today: string, state: DayState) =>
  `${name}, ${lower(relativeDayLabel(day, today))}: ${SPOKEN[state]}`

/** "ontem" ou "terça, 22". */
export function dayWords(day: string, today: string): string {
  const near = lower(relativeDayLabel(day, today))
  return near === 'hoje' || near === 'ontem' ? near : `${lower(weekdayName(day))}, ${Number(day.slice(8))}`
}

export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`

/** Os nomes enquanto cabem numa frase; depois, só quantos são. */
export const namesOf = (habits: { name: string }[]) =>
  habits.length > 3 ? `${habits.length} hábitos` : listOf(habits.map((h) => h.name))
