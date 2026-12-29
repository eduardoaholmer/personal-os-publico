import { type DayItems, weekDays } from '@/features/calendar'
import { type CodeWork, type Milestone, type Project } from '@/features/projects'
import { dueDay, isLate, type Task } from '@/features/tasks'
import { type WorkoutSession } from '@/features/workouts'
import { addDays, daysBetween, localDateKey, localTime, shortDate, weekdayOf, zonedToUtc } from '@/lib/dates'

/** Até onde dá para voltar. Junto com as barras, cabe no que o calendário guarda (90 dias). */
export const WEEKS_BACK = 6
/** Quantas semanas cada barra de números mostra. */
export const WEEKS_SHOWN = 6

// Semanas ---------------------------------------------------------------------------

const firstOf = (day: string, weekStart: number) => weekDays(day, weekStart)[0] as string
export const weekFrom = (first: string) => Array.from({ length: 7 }, (_, i) => addDays(first, i))
export const weeksBetween = (a: string, b: string) => Math.round(daysBetween(a, b) / 7)

/** O primeiro dia da semana a fechar: nos dois primeiros dias ainda é a anterior. */
export function suggestedWeek(today: string, weekStart: number): string {
  const current = firstOf(today, weekStart)
  return daysBetween(current, today) < 2 ? addDays(current, -7) : current
}

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && addDays(text, 0) === text

/** A semana pedida no endereço (um dia dela, "esta" ou "passada"), dentro do que dá para ver. */
export function chosenWeek(asked: string | null, today: string, weekStart: number): string {
  const current = firstOf(today, weekStart)
  if (asked === 'esta') return current
  if (asked === 'passada') return addDays(current, -7)
  if (!asked || !isDay(asked)) return suggestedWeek(today, weekStart)
  const first = firstOf(asked, weekStart)
  const oldest = addDays(current, -7 * WEEKS_BACK)
  return first > current ? current : first < oldest ? oldest : first
}

/** A semana que recebe o que ficou: depois da revisada, e nunca uma que já acabou. */
export function plannedWeek(reviewed: string, today: string, weekStart: number): string {
  const suggested = suggestedWeek(today, weekStart)
  return addDays(reviewed > suggested ? reviewed : suggested, 7)
}

/** "21 a 27 dez" ou "28 dez a 3 jan". */
export function weekLabel(first: string): string {
  const last = addDays(first, 6)
  const sameMonth = first.slice(0, 7) === last.slice(0, 7)
  return `${sameMonth ? Number(first.slice(8)) : shortDate(first)} a ${shortDate(last)}`
}

const NOTE_PREFIX = 'Revisão da semana: '
/** O ano entra no nome para a anotação de uma semana não se confundir com a de outro ano. */
export const noteTitle = (first: string) =>
  `${NOTE_PREFIX}${weekLabel(first)} ${addDays(first, 6).slice(0, 4)}`
export const isWeekNote = (title: string) => title.startsWith(NOTE_PREFIX)

// O que falta decidir ----------------------------------------------------------------

/** Uma tarefa ou um marco esperando uma decisão. É o próprio registro, com o que o cartão mostra. */
export type Pending = {
  key: string
  title: string
  /** O projeto ou, sem projeto, o espaço. */
  place: string
  workspaceId: string
  due: string | null
} & ({ kind: 'task'; task: Task } | { kind: 'milestone'; milestone: Milestone })

export type Names = { projects: Map<string, Project>; spaces: Map<string, string> }

export function pendingTask(task: Task, { projects, spaces }: Names, timeZone: string): Pending {
  return {
    kind: 'task',
    key: `task:${task.id}`,
    title: task.title,
    place: projects.get(task.project_id ?? '')?.name ?? spaces.get(task.workspace_id) ?? '',
    workspaceId: task.workspace_id,
    due: dueDay(task, timeZone),
    task,
  }
}

/** O que venceu e não foi feito, do mais antigo ao mais novo. No mesmo dia, tarefas antes dos marcos. */
export function latePending(
  tasks: Task[],
  milestones: Milestone[],
  names: Names,
  now: Date,
  timeZone: string,
): Pending[] {
  const today = localDateKey(now, timeZone)
  const late = tasks
    .filter((t) => !t.deleted_at && !t.parent_id && isLate(t, now, timeZone))
    .sort(
      (a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? '') || a.created_at.localeCompare(b.created_at),
    )
    .map((t) => pendingTask(t, names, timeZone))
  const missed = milestones
    .filter((m) => !m.deleted_at && !m.completed_at && m.due_on !== null && m.due_on < today)
    .flatMap((milestone): Pending[] => {
      const project = names.projects.get(milestone.project_id)
      if (!project) return []
      return [
        {
          kind: 'milestone',
          key: `milestone:${milestone.id}`,
          title: milestone.name,
          place: `Marco · ${project.name}`,
          workspaceId: project.workspace_id,
          due: milestone.due_on,
          milestone,
        },
      ]
    })
  return [...late, ...missed].sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
}

/** A fila com o que a pessoa mudou: o que ela puxou vem primeiro, o que pulou vai para o fim. */
export function inLine(items: Pending[], front: string | null, skipped: string[]): Pending[] {
  const rank = (item: Pending) => (item.key === front ? -1 : skipped.indexOf(item.key) + 1)
  return [...items].sort((a, b) => rank(a) - rank(b))
}

/** Tem hora marcada, e nesse dia ela já passou. */
function tooLate(item: Pending | undefined, day: string, now: Date, timeZone: string): boolean {
  if (item?.kind !== 'task' || !item.task.has_time || !item.task.due_at) return false
  return zonedToUtc(day, localTime(new Date(item.task.due_at), timeZone), timeZone) <= now
}

/**
 * O dia útil com menos coisa marcada; empatou, o primeiro. Dia que já passou não entra, nem hoje para
 * uma tarefa cuja hora já foi. Sem dia útil pela frente, vale qualquer um.
 */
export function bestDay(
  days: { day: string; load: number }[],
  item: Pending | undefined,
  now: Date,
  timeZone: string,
): string | null {
  const today = localDateKey(now, timeZone)
  const ahead = days.filter(({ day }) => day >= today)
  const fits = ahead.filter(({ day }) => !tooLate(item, day, now, timeZone))
  const workdays = fits.filter(({ day }) => weekdayOf(day) % 6 !== 0)
  const [first, ...rest] = workdays.length ? workdays : fits.length ? fits : ahead
  if (!first) return null
  return rest.reduce((best, other) => (other.load < best.load ? other : best), first).day
}

/** O que dizer do dia sugerido. Com o fim de semana mais vazio, ele é o mais leve só entre os úteis. */
export function bestWords(days: { day: string; load: number }[], best: string, today: string) {
  const load = days.find(({ day }) => day === best)?.load ?? 0
  if (!load) return { note: 'livre', tag: 'livre' }
  return days.some((other) => other.day >= today && other.load < load)
    ? { note: 'dia útil mais leve', tag: 'dia útil' }
    : { note: 'a mais leve', tag: 'mais leve' }
}

// Os dias dos dois lados --------------------------------------------------------------

/** O dia só com o que ainda está por vir: o que já passou da hora está entre as atrasadas. */
export function pendingOf({ day, timed, chips }: DayItems, now: number): DayItems {
  return {
    day,
    timed: timed.filter((i) => !i.done && (i.kind === 'task' ? i.startsAt : i.endsAt) > now),
    chips: chips.filter((c) => !c.done),
  }
}

export type Coming = { key: string; title: string; time: string | null; event: boolean }

/** Na ordem do dia: o que dura o dia inteiro, o que tem hora, os marcos e as tarefas sem hora. */
export function comingOf({ timed, chips }: DayItems, timeZone: string): Coming[] {
  const isEvent = (kind: string) => kind === 'event' || kind === 'google'
  const plain = (c: { key: string; title: string; kind: string }): Coming => ({
    key: c.key,
    title: c.title,
    time: null,
    event: isEvent(c.kind),
  })
  return [
    ...chips.filter((c) => isEvent(c.kind)).map(plain),
    ...timed.map((i) => ({
      ...plain(i),
      time: localTime(new Date(i.startsAt), timeZone).replace(/^0/, ''),
    })),
    ...chips.filter((c) => !isEvent(c.kind)).map(plain),
  ]
}

export type Meeting = { key: string; title: string; workspaceId: string | null }

/** Compromissos do dia que já aconteceram. Tarefa e prazo não entram. */
export function meetingsOf({ day, timed, chips }: DayItems, today: string, now: number): Meeting[] {
  const pick = ({ key, title, workspaceId }: Meeting): Meeting => ({ key, title, workspaceId })
  return [
    ...(day < today ? chips.filter((c) => c.kind === 'event' || c.kind === 'google') : []).map(pick),
    ...timed.filter((i) => i.kind !== 'task' && i.endsAt <= now).map(pick),
  ]
}

/** Junta os registros pelo dia em que aconteceram, no fuso do perfil. */
export function byDay<T>(rows: T[], at: (row: T) => string | null, timeZone: string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const row of rows) {
    const instant = at(row)
    if (!instant) continue
    const day = localDateKey(new Date(instant), timeZone)
    const list = out.get(day)
    if (list) list.push(row)
    else out.set(day, [row])
  }
  return out
}

/** Um dia que passou: o que foi feito nele e o que venceu nele e continua por fazer. */
export type PastDay = {
  day: string
  tasks: Task[]
  milestones: Milestone[]
  workouts: WorkoutSession[]
  /** Tempo de estudo, em ms. */
  study: number
  meetings: Meeting[]
  notes: number
  late: Pending[]
  /** Os commits e as publicações de cada projeto. */
  code: (CodeWork & { project: string })[]
}
