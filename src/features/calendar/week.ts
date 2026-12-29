import { addDays, weekdayOf } from '@/lib/dates'

/** Faixa padrão da grade. */
export const START_HOUR = 7
export const END_HOUR = 23
export const HOUR_PX = 48

/** Os 7 dias da semana de `day`, começando em weekStart (0 = domingo, 1 = segunda). */
export function weekDays(day: string, weekStart: number): string[] {
  const offset = (weekdayOf(day) - weekStart + 7) % 7
  const first = addDays(day, -offset)
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

/** Primeiro dia do mês de `day` somado de `offset` meses. */
export function monthStart(day: string, offset: number): string {
  const [y, m] = day.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 10)
}

/** Mini calendário: 6 semanas que cobrem o mês de `day`. */
export function monthGrid(day: string, weekStart: number): string[][] {
  const first = weekDays(monthStart(day, 0), weekStart)[0] as string
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)))
}

/** "Dezembro de 2026". */
export function monthLabel(day: string): string {
  const [y, m] = day.split('-').map(Number) as [number, number]
  const text = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    Date.UTC(y, m - 1, 1),
  )
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}

/** Intervalo dentro de um dia, em minutos desde a meia-noite local. */
export type Span = { start: number; end: number }

/** Horas visíveis: 7h–23h, estendidas para caber todos os itens. */
export function hourRange(spans: Span[]): { from: number; to: number } {
  let from = START_HOUR
  let to = END_HOUR
  for (const span of spans) {
    from = Math.min(from, Math.floor(span.start / 60))
    to = Math.max(to, Math.ceil(span.end / 60))
  }
  return { from, to: Math.min(to, 24) }
}

/** Posição na grade em px, a partir da primeira hora visível. */
export function boxOf(span: Span, fromHour: number): { top: number; height: number } {
  return {
    top: ((span.start - fromHour * 60) / 60) * HOUR_PX,
    height: Math.max(((span.end - span.start) / 60) * HOUR_PX, 22),
  }
}

/** Faixa lateral de cada item empilhado: três já ocupam bem a coluna. */
export const stackOffset = (columns: number) => Math.min(0.3, 0.6 / Math.max(1, columns - 1))

export type Placed<T> = {
  item: T
  column: number
  columns: number
  /** Numa coluna estreita, quem começa depois fica por cima, deslocado: o começo de quem o cobre. */
  coveredFrom?: number
  /** Dá para empilhar assim: ninguém do grupo começa junto. */
  stacked: boolean
}

/** Itens que se sobrepõem ficam lado a lado; cada grupo divide a largura em colunas. */
export function layoutDay<T extends Span>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Placed<T>[] = []
  let group: Placed<T>[] = []
  let ends: number[] = []
  let groupEnd = -Infinity
  const close = () => {
    const stacked = ends.length > 1 && new Set(group.map(({ item }) => item.start)).size === group.length
    group.forEach((placed, i) => {
      placed.columns = ends.length
      placed.stacked = stacked
      if (stacked) placed.coveredFrom = group[i + 1]?.item.start
    })
    group = []
    ends = []
  }
  for (const item of sorted) {
    if (item.start >= groupEnd) {
      close()
      groupEnd = -Infinity
    }
    let column = ends.findIndex((end) => end <= item.start)
    if (column === -1) {
      column = ends.length
      ends.push(item.end)
    } else {
      ends[column] = item.end
    }
    const placed: Placed<T> = { item, column, columns: 1, stacked: false }
    group.push(placed)
    out.push(placed)
    groupEnd = Math.max(groupEnd, item.end)
  }
  close()
  return out
}
