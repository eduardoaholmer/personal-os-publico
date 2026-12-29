import { addDays, daysBetween, localDateKey } from '@/lib/dates'
import { firstDay, happensOn, nextDayOf } from '@/lib/occurrences'
import { shiftRule } from '@/lib/recurrence'

import { type EventFields, type EventPatch, type NewEvent } from './api'
import { changedFields } from './draft'
import { type CalendarEvent } from './types'

export { firstDay, happensOn, nextDayOf, occurrenceOn, occurrencesTouching } from '@/lib/occurrences'

/** "Só este" ou "este e os próximos". */
export type Scope = 'this' | 'next'

/** Qual ocorrência abrir: a pedida na URL, a próxima ou, se a série acabou, a primeira. */
export function dayToOpen(
  event: CalendarEvent,
  asked: (string | null)[],
  today: string,
  timeZone: string,
): string {
  const valid = asked.find((day) => day !== null && happensOn(event, day, timeZone))
  return valid ?? nextDayOf(event, today, timeZone) ?? firstDay(event, timeZone)
}

export type SeriesChange = {
  create?: NewEvent
  /** Muda o registro da série. */
  patch?: EventPatch
  /** Os valores de antes, para "Desfazer". */
  undo?: EventPatch
}

const startOf = (fields: EventFields, timeZone: string) =>
  fields.all_day
    ? (fields.starts_on ?? '')
    : fields.starts_at
      ? localDateKey(new Date(fields.starts_at), timeZone)
      : ''

const undoOf = (series: CalendarEvent, patch: EventPatch) =>
  Object.fromEntries(Object.keys(patch).map((key) => [key, series[key as keyof CalendarEvent]])) as EventPatch

/**
 * Salvar uma ocorrência. "Só este" sai da série e vira um evento avulso. "Este e os
 * próximos" encerra a série na véspera e começa outra; na primeira ocorrência, muda a
 * série inteira.
 */
export function changeSeries(
  series: CalendarEvent,
  day: string,
  scope: Scope,
  fields: EventFields,
  id: string,
  timeZone: string,
): SeriesChange {
  const skip = series.recurrence_skip ?? []
  if (scope === 'this') {
    const patch = { recurrence_skip: [...skip, day] }
    return {
      create: { id, ...fields, recurrence: null, recurrence_until: null, recurrence_skip: [] },
      patch,
      undo: undoOf(series, patch),
    }
  }
  // A série mudou de dia (terça → quarta): os dias pulados andam junto.
  const moved = daysBetween(day, startOf(fields, timeZone))
  const kept = skip.filter((d) => d >= day).map((d) => addDays(d, moved))
  if (day === firstDay(series, timeZone)) {
    const next = fields.recurrence ? kept : []
    const patch: EventPatch = {
      ...changedFields(series, fields),
      ...(next.join() === skip.join() ? {} : { recurrence_skip: next }),
    }
    return { patch, undo: undoOf(series, patch) }
  }
  const patch = { recurrence_until: addDays(day, -1) }
  return {
    create: { id, ...fields, recurrence_skip: fields.recurrence ? kept : [] },
    patch,
    undo: undoOf(series, patch),
  }
}

export function removeFromSeries(
  series: CalendarEvent,
  day: string,
  scope: Scope,
  timeZone: string,
): SeriesChange {
  const patch: EventPatch =
    scope === 'this'
      ? { recurrence_skip: [...(series.recurrence_skip ?? []), day] }
      : day === firstDay(series, timeZone)
        ? { deleted_at: new Date().toISOString() }
        : { recurrence_until: addDays(day, -1) }
  return { patch, undo: undoOf(series, patch) }
}

/** Trocar a data no formulário leva a regra junto ("toda terça" vira "toda quarta"). */
export const ruleForDay = (rule: string | null, from: string, to: string) =>
  rule && /^\d{4}-\d{2}-\d{2}$/.test(to) && /^\d{4}-\d{2}-\d{2}$/.test(from)
    ? shiftRule(rule, from, to)
    : rule

/** Os campos de um evento já existente, para copiá-lo com outra data. */
export function fieldsFrom(event: CalendarEvent): EventFields {
  return {
    title: event.title,
    workspace_id: event.workspace_id,
    all_day: event.all_day,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    starts_on: event.starts_on,
    ends_on: event.ends_on,
    location: event.location,
    notes: event.notes,
    remind_before: event.remind_before,
    remind_before_2: event.remind_before_2,
    recurrence: event.recurrence,
    recurrence_until: event.recurrence_until,
    course_id: event.course_id ?? null,
  }
}

/** Endereço do item na agenda. Numa série, leva o dia da ocorrência. */
export const eventPath = (event: CalendarEvent, day: string) =>
  event.recurrence ? `/agenda?dia=${day}&evento=${event.id}` : `/agenda?evento=${event.id}`
