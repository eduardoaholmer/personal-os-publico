import { dueDay, isLate, type Task } from '@/features/tasks'
import { addDays, daysBetween, localDateKey, weekdayOf } from '@/lib/dates'

import { type Clock } from './overview'

/** A linha do tempo mostra duas semanas para trás e seis (cinco, na miniatura) para a frente. */
export const BACK = 14
export const AHEAD = 42
export const AHEAD_MINI = 35

/** Onde o dia cai na linha, de 0 a 100. Fora da janela, passa das pontas. */
export const placeOf = (day: string, today: string, ahead: number): number =>
  ((daysBetween(today, day) + BACK) / (BACK + ahead)) * 100

/** O dia para onde vai um marco arrastado `dx` numa linha de `width`. Fica entre hoje e o fim da janela. */
export function draggedDay(
  from: string,
  dx: number,
  width: number,
  { today, ahead }: { today: string; ahead: number },
): string {
  const day = addDays(from, width > 0 ? Math.round((dx / width) * (BACK + ahead)) : 0)
  const last = addDays(today, ahead)
  return day < today ? today : day > last ? last : day
}

/** As segundas da janela. `labeled` diz se a data cabe: longe de "hoje" e da borda. */
export function mondaysOf(today: string, ahead: number): { day: string; left: number; labeled: boolean }[] {
  return Array.from({ length: BACK + ahead + 1 }, (_, i) => addDays(today, i - BACK))
    .filter((day) => weekdayOf(day) === 1)
    .map((day) => ({ day, left: placeOf(day, today, ahead) }))
    .filter(({ left }) => left < 97)
    .map((monday) => ({ ...monday, labeled: Math.abs(daysBetween(today, monday.day)) > 3 }))
}

export type Tick = { id: string; left: number; kind: 'done' | 'open' | 'late'; index: number }
/** Mais que isto no mesmo dia vira borrão: o quadro é quem conta. */
const MAX_SAME_DAY = 5

/** Um traço por tarefa: a feita no dia em que terminou, a aberta no prazo. Sem data, não aparece. */
export function ticksOf(tasks: Task[], { now, today, timeZone }: Clock, ahead: number): Tick[] {
  const used = new Map<string, number>()
  return tasks.flatMap((task) => {
    const day = task.completed_at
      ? localDateKey(new Date(task.completed_at), timeZone)
      : dueDay(task, timeZone)
    if (!day) return []
    const left = placeOf(day, today, ahead)
    const index = used.get(day) ?? 0
    if (left < 0 || left > 100 || index >= MAX_SAME_DAY) return []
    used.set(day, index + 1)
    const kind = task.completed_at ? 'done' : isLate(task, now, timeZone) ? 'late' : 'open'
    return [{ id: task.id, left, kind, index }]
  })
}

type Label = { center: number; width: number }
/** O quanto um nome pode sair de cima do seu losango. */
const HOLD = 10
const BETWEEN = 12
const WIDEST = 170
const NARROWEST = 40

/**
 * O nome de cada marco fica centrado no losango dele. Dois vizinhos se afastam até caber; se não der,
 * o texto encurta. Recebe na ordem da linha e devolve onde cada nome começa e a largura que ele tem.
 */
export function spreadLabels(labels: Label[], width: number): { left: number; width: number }[] {
  const boxes = labels.map(({ center, width: natural }) => {
    const w = Math.min(natural, WIDEST)
    return { center, w, left: Math.min(width - w, Math.max(0, center - w / 2)) }
  })
  const hold = (box: (typeof boxes)[number]) => {
    box.left = Math.min(box.center - HOLD, Math.max(box.center - box.w + HOLD, box.left))
  }
  for (let turn = 0; turn < 6; turn += 1)
    for (let i = 1; i < boxes.length; i += 1) {
      const [a, b] = [boxes[i - 1] as (typeof boxes)[number], boxes[i] as (typeof boxes)[number]]
      const overlap = a.left + a.w + BETWEEN - b.left
      if (overlap <= 0) continue
      a.left -= overlap / 2
      b.left += overlap / 2
      hold(a)
      hold(b)
    }
  return boxes.map((box, i) => {
    const next = boxes[i + 1]
    const end = next ? next.left - HOLD : width
    return { left: box.left, width: Math.max(NARROWEST, Math.min(box.w, end - box.left)) }
  })
}
