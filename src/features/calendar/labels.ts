import { localTime } from '@/lib/dates'

import { type DayChip, type TimedItem } from './items'

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export const KIND_LABEL: Record<TimedItem['kind'], string> = {
  event: 'Evento',
  task: 'Tarefa',
  google: 'Google',
}

export const CHIP_LABEL: Record<DayChip['kind'], string> = {
  milestone: 'Marco',
  task: 'Prazo',
  event: 'Dia inteiro',
  google: 'Google, dia inteiro',
}

export function timeRange(item: TimedItem, timeZone: string): string {
  return `${localTime(new Date(item.startsAt), timeZone)}–${localTime(new Date(item.endsAt), timeZone)}`
}

/**
 * "10:00 a 11:00", com as horas de verdade mesmo quando o item passa da meia-noite. Tarefa só tem
 * hora marcada: o fim dela é só o espaço que ocupa na grade.
 */
export const spanOf = (item: TimedItem, timeZone: string) =>
  (item.kind === 'task' ? [item.startsAt] : [item.startsAt, item.endsAt])
    .map((at) => localTime(new Date(at), timeZone).replace(/^0(?=\d)/, ''))
    .join(' a ')

/** O nome do item para quem ouve a tela. */
export const itemName = (item: TimedItem, timeZone: string) =>
  `${kindOf(item)}: ${item.title}, ${spanOf(item, timeZone)}`

export const kindOf = (item: TimedItem) =>
  item.kind === 'task' && item.done ? 'Tarefa feita' : KIND_LABEL[item.kind]

export const chipKind = (chip: DayChip) =>
  `${CHIP_LABEL[chip.kind]}${chip.done ? (chip.kind === 'task' ? ' feito' : ' concluído') : ''}`

export const chipName = (chip: DayChip) => `${chipKind(chip)}: ${chip.title}`

export const placeOf = (item: TimedItem) =>
  item.kind === 'event' ? item.event.location : item.kind === 'google' ? item.google.location : ''
