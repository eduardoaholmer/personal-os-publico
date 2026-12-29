import { zonedToUtc } from '@/lib/dates'

/** Sem hora, o aviso conta a partir das 9h do dia (o mesmo do banco). */
const DAY_START = 9 * 60
const DAY = 1440

export type ReminderWhen =
  /** Item com hora: o instante. */
  | { at: string }
  /** Item sem hora ou de dia inteiro: YYYY-MM-DD. */
  | { day: string }

/** "10 minutos antes", "No dia, às 9:00", "1 dia antes, às 9:00". */
export function reminderLabel(before: number, timed: boolean): string {
  if (timed) {
    if (before === 0) return 'Na hora'
    if (before % DAY === 0) return before === DAY ? '1 dia antes' : `${before / DAY} dias antes`
    if (before % 60 === 0) return before === 60 ? '1 hora antes' : `${before / 60} horas antes`
    return before === 1 ? '1 minuto antes' : `${before} minutos antes`
  }
  const days = Math.max(0, Math.ceil((before - DAY_START) / DAY))
  const minutes = DAY_START - before + days * DAY
  const time = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
  if (days === 0) return `No dia, às ${time}`
  return `${days === 1 ? '1 dia' : `${days} dias`} antes, às ${time}`
}

/** As opções da lista; um valor fora delas (ex.: o prazo perdeu a hora) entra no fim. */
export function reminderOptions(timed: boolean, current: number | null) {
  const values = timed ? [0, 5, 10, 30, 60, DAY] : [0, DAY, 2 * DAY]
  if (current !== null && !values.includes(current)) values.push(current)
  return values.map((value) => ({ value, label: reminderLabel(value, timed) }))
}

export type ReminderPair = { remind_before: number | null; remind_before_2: number | null }

/** Os minutos dos lembretes ligados. */
export const reminderValues = (pair: ReminderPair) =>
  [pair.remind_before, pair.remind_before_2].filter((value) => value !== null)

/**
 * Troca um dos dois lembretes pelo valor escolhido na lista ('' = nenhum). Sem o primeiro, o
 * segundo passa para o lugar dele; iguais, fica um.
 */
export function changeReminder(pair: ReminderPair, slot: 1 | 2, chosen: string): ReminderPair {
  const value = chosen === '' ? null : Number(chosen)
  const first = slot === 1 ? value : pair.remind_before
  const second = slot === 2 ? value : pair.remind_before_2
  if (first === null) return { remind_before: second, remind_before_2: null }
  return { remind_before: first, remind_before_2: second === first ? null : second }
}

export function reminderAt(when: ReminderWhen, before: number, timeZone: string): Date {
  const base = 'at' in when ? new Date(when.at) : zonedToUtc(when.day, '09:00', timeZone)
  return new Date(base.getTime() - before * 60_000)
}
