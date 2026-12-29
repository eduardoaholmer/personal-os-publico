import { type GoogleEventBody, type RawGoogleEvent } from './google.ts'
import {
  addDaysTo,
  APP_LINK,
  type EventSource,
  eventToGoogle,
  type TaskSource,
  taskToGoogle,
  wallClock,
} from './mapping.ts'

/**
 * Mesclagem de três vias entre o item do app e o evento no Google. O espelho (mirror) guarda como
 * cada lado estava na última vez em que os dois combinaram; comparar com ele diz quem mudou o quê:
 * - só o Google mudou o campo: vem para o app;
 * - só o app mudou: vai para o Google;
 * - os dois mudaram para o mesmo valor: nada a fazer;
 * - os dois mudaram para valores diferentes: conflito, a pessoa escolhe.
 * Cada lado é comparado no próprio formato, para a formatação do Google não parecer uma edição.
 */

export type SourceType = 'task' | 'event'
type Row = Record<string, unknown>
type Group = 'title' | 'done' | 'when' | 'location' | 'notes' | 'repeat' | 'skip'
type Snapshot = Partial<Record<Group, string | string[]>>

export type Mirror = { app: Snapshot; google: Snapshot; updated: string }

/** google null: o Google tem algo que o app não sabe representar (ex.: "toda segunda terça do mês"). */
export type ConflictField = { app: Row; google: Row | null; seen: { app: string; google: string } }
export type Conflict = { at: string; fields: Partial<Record<Group, ConflictField>> }

export type Plan = {
  /** Colunas para gravar no app. */
  patch: Row
  /** Campos para gravar no Google; vazio = nada a enviar. */
  body: Partial<GoogleEventBody>
  conflict: Conflict | null
  /** Dias da série que o Google mudou sozinhos: no app, ficam por conta do evento do Google. */
  detached: string[]
  /** O espelho para guardar, com o evento como ficou no Google depois do envio. */
  mirror(event: RawGoogleEvent): Mirror
}

const FIELDS: Record<SourceType, Group[]> = {
  task: ['title', 'when'],
  event: ['title', 'when', 'location', 'notes', 'repeat'],
}

const COLUMNS: Record<SourceType, Partial<Record<Group, string[]>>> = {
  task: { title: ['title'], when: ['due_at', 'has_time'] },
  event: {
    title: ['title'],
    when: ['all_day', 'starts_at', 'ends_at', 'starts_on', 'ends_on'],
    location: ['location'],
    notes: ['notes'],
    repeat: ['recurrence', 'recurrence_until'],
  },
}

const TITLE_MAX: Record<SourceType, number> = { task: 500, event: 300 }
const LOCATION_MAX = 500
const NOTES_MAX = 20_000

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const iso = (value: unknown) => (value ? new Date(String(value)).toISOString() : '')
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const list = (value: unknown) => (Array.isArray(value) ? value.map(String).sort() : [])
const union = (...lists: string[][]) => [...new Set(lists.flat())].sort()
const without = (from: string[], drop: string[]) => from.filter((item) => !drop.includes(item))

// Retrato de cada lado --------------------------------------------------------------

function appSnapshot(type: SourceType, source: Row): Snapshot {
  if (type === 'task')
    return { title: text(source.title), done: source.completed_at ? 'feita' : '', when: iso(source.due_at) }
  return {
    title: text(source.title),
    when: source.all_day
      ? `${String(source.starts_on)}/${String(source.ends_on)}`
      : `${iso(source.starts_at)}/${iso(source.ends_at)}`,
    location: text(source.location),
    notes: text(source.notes),
    repeat: source.recurrence ? `${String(source.recurrence)}|${String(source.recurrence_until ?? '')}` : '',
    skip: list(source.recurrence_skip),
  }
}

/** "✓ " é o app que põe na tarefa feita: não faz parte do título. */
const summaryOf = (type: SourceType, event: RawGoogleEvent) =>
  type === 'task' ? text(event.summary).replace(/^✓\s*/, '') : text(event.summary)

const edge = (when: RawGoogleEvent['start']) => when?.date ?? iso(when?.dateTime)

function googleSnapshot(type: SourceType, event: RawGoogleEvent, timeZone: string): Snapshot {
  // O fim do bloco da tarefa não existe no app: mudar só a duração não é uma mudança.
  if (type === 'task') return { title: summaryOf(type, event), when: edge(event.start) }
  return {
    title: summaryOf(type, event),
    when: `${edge(event.start)}/${edge(event.end)}`,
    location: text(event.location),
    notes: event.description ?? '',
    repeat: (event.recurrence ?? [])
      .filter((line) => !line.startsWith('EXDATE'))
      .sort()
      .join('\n'),
    skip: skippedDays(event.recurrence ?? [], timeZone),
  }
}

// Do Google para as colunas do app ----------------------------------------------------

const dashed = (compact: string) => `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`

/** Instante no formato do RRULE: 20261229T170000Z. */
const compactInstant = (value: string) =>
  Date.parse(`${dashed(value)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15) || '00'}Z`)

function skippedDays(lines: string[], timeZone: string): string[] {
  return union(
    lines
      .filter((line) => line.startsWith('EXDATE'))
      .flatMap((line) => line.slice(line.indexOf(':') + 1).split(','))
      .filter((value) => /^\d{8}/.test(value))
      .map((value) => (value.endsWith('Z') ? wallClock(compactInstant(value), timeZone).day : dashed(value))),
  )
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** RRULE do Google na regra simples do app; null se o app não sabe representar. */
export function appRepeat(
  lines: string[],
  first: { day: string; time: string } | null,
  timeZone: string,
): { recurrence: string | null; recurrence_until: string | null } | null {
  const rules = lines.filter((line) => !line.startsWith('EXDATE'))
  if (rules.length === 0) return { recurrence: null, recurrence_until: null }
  const line = rules[0] ?? ''
  if (rules.length > 1 || !line.startsWith('RRULE:') || !first) return null
  const parts = new Map(
    line
      .slice(6)
      .split(';')
      .map((part) => part.split('=') as [string, string]),
  )
  const take = (key: string) => {
    const value = parts.get(key)
    parts.delete(key)
    return value
  }

  take('WKST')
  const freq = take('FREQ')
  const interval = Number(take('INTERVAL') ?? 1)
  const until = take('UNTIL')
  const byDay = take('BYDAY')?.split(',')
  let monthDays = take('BYMONTHDAY')?.split(',').map(Number)
  // "O último dia que existir" (28,29,30,31 com BYSETPOS=-1) é como o app manda o dia 31.
  if (monthDays && monthDays.length > 1) {
    if (take('BYSETPOS') !== '-1' || monthDays[0] !== 28) return null
    monthDays = monthDays.slice(-1)
  }
  const month = take('BYMONTH')
  if (parts.size > 0 || !Number.isInteger(interval) || interval < 1) return null

  const out = [`FREQ=${freq}`]
  if (interval > 1) out.push(`INTERVAL=${interval}`)
  if (freq === 'WEEKLY') {
    if (monthDays || month) return null
    if (byDay) {
      const days = byDay.map((code) => DAY_CODES.indexOf(code))
      if (days.includes(-1)) return null
      out.push(
        `BYDAY=${days
          .sort()
          .map((day) => DAY_CODES[day])
          .join(',')}`,
      )
    }
  } else if (byDay) return null
  else if (freq === 'MONTHLY') {
    if (month) return null
    if (monthDays) {
      if (!((monthDays[0] ?? 0) >= 1)) return null
      out.push(`BYMONTHDAY=${monthDays[0]}`)
    }
  } else if (freq === 'YEARLY') {
    // No app, o aniversário é sempre o dia do primeiro evento.
    if (month && Number(month) !== Number(first.day.slice(5, 7))) return null
    if (monthDays && monthDays[0] !== Number(first.day.slice(8, 10))) return null
  } else if (freq !== 'DAILY' || monthDays || month) return null

  let last: string | null = null
  if (until && !until.includes('T')) last = dashed(until)
  else if (until) {
    const wall = wallClock(compactInstant(until), timeZone)
    // Termina antes da hora do evento: esse dia já não acontece.
    last = wall.time < first.time ? addDaysTo(wall.day, -1) : wall.day
  }
  return { recurrence: out.join(';'), recurrence_until: last }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' }

/** A descrição sem o link do app. Editada no Google, ela vira HTML: volta a ser texto. */
export function notesFrom(description: string): string {
  let plain = description
  if (/<\/?[a-z][^>]*>/i.test(plain))
    plain = plain
      .replace(/<br\s*\/?>|<\/(p|div|li|ul|ol)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, '')
      .replace(/&#(\d+);/g, (_all, code: string) => String.fromCodePoint(Number(code)))
      .replace(/&(amp|lt|gt|quot|nbsp);/g, (_all, name: string) => ENTITIES[name] ?? '')
  return plain
    .split('\n')
    .filter((line) => !line.trim().startsWith(APP_LINK))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function whenFrom(type: SourceType, event: RawGoogleEvent, source: Row, timeZone: string): Row | null {
  const { start, end } = event
  if (type === 'task') {
    if (start?.dateTime) return { due_at: iso(start.dateTime), has_time: true }
    if (!start?.date) return null
    // Virou dia inteiro no Google: a tarefa muda de dia e mantém o horário, para continuar na agenda.
    const { time } = wallClock(Date.parse(String(source.due_at)), timeZone)
    return { due_at: new Date(instantOf(start.date, time, timeZone)).toISOString(), has_time: true }
  }
  if (start?.date) {
    const last = end?.date ? addDaysTo(end.date, -1) : start.date
    return {
      all_day: true,
      starts_on: start.date,
      ends_on: last < start.date ? start.date : last,
      starts_at: null,
      ends_at: null,
    }
  }
  if (!start?.dateTime || !end?.dateTime || Date.parse(end.dateTime) <= Date.parse(start.dateTime))
    return null
  return {
    all_day: false,
    starts_at: iso(start.dateTime),
    ends_at: iso(end.dateTime),
    starts_on: null,
    ends_on: null,
  }
}

/** Instante de um dia e hora de parede no fuso. */
function instantOf(day: string, time: string, timeZone: string): number {
  const wall = Date.parse(`${day}T${time}Z`)
  const offset = (at: number) => {
    const local = wallClock(at, timeZone)
    return Date.parse(`${local.day}T${local.time}Z`) - at
  }
  return wall - offset(wall - offset(wall))
}

function firstOf(event: RawGoogleEvent, timeZone: string) {
  if (event.start?.date) return { day: event.start.date, time: '00:00:00' }
  return event.start?.dateTime ? wallClock(Date.parse(event.start.dateTime), timeZone) : null
}

/** O valor do Google nas colunas do app; null se o app não sabe representar. */
function toApp(
  group: Group,
  type: SourceType,
  event: RawGoogleEvent,
  source: Row,
  timeZone: string,
): Row | null {
  switch (group) {
    case 'title': {
      const title = summaryOf(type, event).slice(0, TITLE_MAX[type]).trim()
      return title ? { title } : null
    }
    case 'when':
      return whenFrom(type, event, source, timeZone)
    case 'location':
      return { location: text(event.location).slice(0, LOCATION_MAX) }
    case 'notes':
      return { notes: notesFrom(event.description ?? '').slice(0, NOTES_MAX) }
    case 'repeat':
      return appRepeat(event.recurrence ?? [], firstOf(event, timeZone), timeZone)
    default:
      return null
  }
}

// Dias de uma série mudados sozinhos no Google ------------------------------------------

export type Exceptions = { cancelled: string[]; moved: string[] }

/** Separa os dias apagados dos mudados. Resposta a convite ou lembrete próprio não é mudança. */
export function exceptionsOf(
  master: RawGoogleEvent,
  instances: RawGoogleEvent[],
  timeZone: string,
): Exceptions {
  const out: Exceptions = { cancelled: [], moved: [] }
  const length = (event: RawGoogleEvent) =>
    Date.parse(event.end?.date ?? event.end?.dateTime ?? '') -
    Date.parse(event.start?.date ?? event.start?.dateTime ?? '')
  for (const instance of instances) {
    const original = instance.originalStartTime
    const day =
      original?.date ?? (original?.dateTime && wallClock(Date.parse(original.dateTime), timeZone).day)
    if (!day) continue
    if (instance.status === 'cancelled') out.cancelled.push(day)
    else if (
      edge(instance.start) !== edge(original) ||
      length(instance) !== length(master) ||
      text(instance.summary) !== text(master.summary) ||
      text(instance.location) !== text(master.location) ||
      text(instance.description) !== text(master.description)
    )
      out.moved.push(day)
  }
  return out
}

// O plano -------------------------------------------------------------------------------

type Input = {
  type: SourceType
  source: Row
  /** null: vínculo sem retrato. Vale o app, como num primeiro envio. */
  mirror: Mirror | null
  event: RawGoogleEvent
  previous: Conflict | null
  detached: string[]
  exceptions: Exceptions
  timeZone: string
  appUrl: string
  now: number
}

export function reconcile(input: Input): Plan {
  const { type, source, event, timeZone, exceptions } = input
  const app = appSnapshot(type, source)
  const google = googleSnapshot(type, event, timeZone)
  const base = input.mirror ?? { app: {}, google, updated: '' }
  const patch: Row = {}
  const fields: Conflict['fields'] = {}
  const push = new Set<Group>()

  for (const group of FIELDS[type]) {
    const mine = !same(app[group], base.app[group])
    const theirs = !same(google[group], base.google[group])
    if (!theirs) {
      if (mine) push.add(group)
      continue
    }
    const row = toApp(group, type, event, source, timeZone)
    if (row && same(appSnapshot(type, { ...source, ...row })[group], app[group])) continue
    if (row && !mine) {
      Object.assign(patch, row)
      continue
    }
    fields[group] = {
      app: Object.fromEntries((COLUMNS[type][group] ?? []).map((column) => [column, source[column] ?? null])),
      google: row,
      seen: { app: String(app[group] ?? ''), google: String(google[group] ?? '') },
    }
  }

  // Dias pulados são um conjunto: o que cada lado pôs ou tirou se soma, sem escolha.
  let detached: string[] = []
  const repeats = Boolean({ ...source, ...patch }.recurrence)
  if (type === 'event' && repeats) {
    const [mine, theirs, before] = [list(app.skip), list(google.skip), list(base.google.skip)]
    const next = union(
      without(mine, without(before, theirs)),
      without(theirs, before),
      exceptions.cancelled,
      exceptions.moved,
    )
    if (!same(next, mine)) patch.recurrence_skip = next
    detached = without(union(input.detached, exceptions.moved), exceptions.cancelled).filter((day) =>
      next.includes(day),
    )
    if (!same(mine, list(base.app.skip))) push.add('skip')
  }
  if (type === 'task' && !same(app.done, base.app.done)) push.add('done')

  // Enquanto a escolha não vem, o que iria no mesmo campo do Google espera junto.
  const held = new Set<Group>(Object.keys(fields) as Group[])
  if (held.has('title')) held.add('done')
  // Os dias pulados e o fim da série são escritos com a hora do evento.
  if (held.has('when') && repeats) held.add('repeat')
  if (held.has('repeat')) held.add('skip')
  for (const group of held) push.delete(group)

  const merged: Row = { ...source, ...patch }
  const body: Partial<GoogleEventBody> = {}
  if (push.size > 0) {
    const full =
      type === 'task'
        ? taskToGoogle(merged as TaskSource, timeZone, input.appUrl)
        : eventToGoogle(
            // O dia que mudou sozinho no Google continua existindo lá.
            { ...merged, recurrence_skip: without(list(merged.recurrence_skip), detached) } as EventSource,
            timeZone,
            input.appUrl,
          )
    if (push.has('title') || push.has('done')) body.summary = full.summary
    if (push.has('location')) body.location = full.location
    if (push.has('notes')) body.description = full.description
    if (push.has('when')) Object.assign(body, { start: full.start, end: full.end })
    // Os dias pulados e o fim da série levam a hora do evento: mudou a hora, vão junto.
    if (push.has('repeat') || push.has('skip') || (push.has('when') && repeats && !held.has('repeat')))
      body.recurrence = full.recurrence
  }

  const conflict = Object.keys(fields).length
    ? {
        at:
          input.previous && same(Object.keys(input.previous.fields), Object.keys(fields))
            ? input.previous.at
            : new Date(input.now).toISOString(),
        fields,
      }
    : null

  return {
    patch,
    body,
    conflict,
    detached,
    mirror(after) {
      const next = firstMirror(type, merged, after, timeZone)
      // Onde falta escolher, continua valendo o retrato de quando os dois combinavam.
      const keep = (now: Snapshot, old: Snapshot): Snapshot =>
        Object.fromEntries(
          Object.entries(now).flatMap(([group, value]) => {
            if (!held.has(group as Group)) return [[group, value]]
            const before = old[group as Group]
            return before === undefined ? [] : [[group, before]]
          }),
        )
      return { ...next, app: keep(next.app, base.app), google: keep(next.google, base.google) }
    },
  }
}

/** Primeiro envio: os dois lados acabaram de combinar. */
export function firstMirror(type: SourceType, source: Row, event: RawGoogleEvent, timeZone: string): Mirror {
  return {
    app: appSnapshot(type, source),
    google: googleSnapshot(type, event, timeZone),
    updated: event.updated ?? '',
  }
}
