import { weekdayOf } from './dates.ts'

/**
 * Frequência de um hábito, num texto só (como no banco): "daily", "days:135" (0 = domingo)
 * ou "week:3" (vezes por semana, em qualquer dia).
 */
export type Frequency = { kind: 'daily' } | { kind: 'days'; days: number[] } | { kind: 'week'; times: number }

export function parseFrequency(text: string): Frequency {
  const [kind, value = ''] = text.split(':')
  if (kind === 'days') return { kind, days: [...new Set([...value].map(Number))].sort() }
  if (kind === 'week') return { kind, times: Number(value) || 1 }
  return { kind: 'daily' }
}

export function formatFrequency(frequency: Frequency): string {
  if (frequency.kind === 'week') return `week:${frequency.times}`
  if (frequency.kind === 'daily' || new Set(frequency.days).size === 7) return 'daily'
  return `days:${[...new Set(frequency.days)].sort().join('')}`
}

const SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const EVERY = [
  'Todo domingo',
  'Toda segunda',
  'Toda terça',
  'Toda quarta',
  'Toda quinta',
  'Toda sexta',
  'Todo sábado',
]

/** "Todo dia", "Toda sexta", "Seg, qua e sex", "De segunda a sexta", "3 vezes por semana". */
export function describeFrequency(text: string): string {
  const frequency = parseFrequency(text)
  if (frequency.kind === 'daily') return 'Todo dia'
  if (frequency.kind === 'week')
    return `${frequency.times} ${frequency.times === 1 ? 'vez' : 'vezes'} por semana`
  if (frequency.days.length === 1) return EVERY[frequency.days[0] as number] ?? ''
  if (frequency.days.join('') === '12345') return 'De segunda a sexta'
  // Segunda primeiro; domingo no fim.
  const names = [...frequency.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => SHORT[d] ?? '')
  const list = `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
  return list.charAt(0).toUpperCase() + list.slice(1)
}

/** O hábito pode ser feito neste dia da semana? (por semana: qualquer dia) */
export const scheduledOn = (frequency: Frequency, day: string) =>
  frequency.kind !== 'days' || frequency.days.includes(weekdayOf(day))
