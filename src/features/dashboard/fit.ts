import { type Breakpoint, type WidgetId } from './layout'

export type Cell = { width: number; tall: boolean }

/** Quanto incomoda ver o bloco em cada largura, em colunas de doze: 0 é a melhor. */
const COST: Record<WidgetId, Record<number, number>> = {
  tarefas: { 4: 7, 5: 4, 6: 1, 7: 0, 8: 1, 12: 3 },
  olhar: { 4: 0, 5: 0, 6: 1, 7: 2, 8: 3, 12: 5 },
  habitos: { 4: 0, 5: 0, 6: 1, 7: 2, 8: 4, 12: 6 },
  refeicoes: { 4: 0, 5: 1, 6: 2, 7: 4, 8: 5, 12: 8 },
  treino: { 4: 0, 5: 1, 6: 2, 7: 4, 8: 5, 12: 8 },
  estudos: { 4: 0, 5: 0, 6: 1, 7: 2, 8: 3, 12: 6 },
  projetos: { 4: 7, 5: 3, 6: 1, 7: 0, 8: 0, 12: 2 },
  notas: { 4: 3, 5: 0, 6: 0, 7: 1, 8: 1, 12: 1 },
  ideias: { 4: 1, 5: 0, 6: 0, 7: 1, 8: 2, 12: 4 },
  leituras: { 4: 1, 5: 0, 6: 0, 7: 1, 8: 2, 12: 4 },
  atalhos: { 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 12: 0 },
}
/** Os que cabem um sobre o outro ao lado de Tarefas, que é alta. */
const SHORT: WidgetId[] = ['olhar', 'habitos', 'notas', 'ideias', 'leituras']
/** Tarefas ao lado de um bloco só deixa um dos dois com sobra. */
const LONELY_TASKS = 2

/** Uma linha possível. `tall` é a posição de Tarefas quando ela ocupa duas linhas. */
type Row = { widths: number[]; tall?: number }
const ROWS: Record<Exclude<Breakpoint, 'mobile'>, Row[]> = {
  desktop: [
    { widths: [12] },
    { widths: [7, 5] },
    { widths: [5, 7] },
    { widths: [6, 6] },
    { widths: [8, 4] },
    { widths: [4, 8] },
    { widths: [4, 4, 4] },
    { widths: [7, 5, 5], tall: 0 },
    { widths: [5, 7, 5], tall: 1 },
  ],
  tablet: [
    { widths: [12] },
    { widths: [6, 6] },
    { widths: [6, 6, 6], tall: 0 },
    { widths: [6, 6, 6], tall: 1 },
  ],
}

/**
 * A largura de cada bloco para que toda linha feche as doze colunas, na ordem da pessoa. Testa as
 * linhas possíveis e fica com a combinação que menos aperta ou estica.
 */
export function fit(ids: WidgetId[], breakpoint: Breakpoint): Cell[] {
  if (breakpoint === 'mobile') return ids.map(() => ({ width: 12, tall: false }))
  const best: Array<{ cost: number; cells: Cell[] }> = [{ cost: 0, cells: [] }]
  for (let end = 1; end <= ids.length; end += 1) {
    let found = { cost: Infinity, cells: [] as Cell[] }
    for (const { widths, tall } of ROWS[breakpoint]) {
      const before = best[end - widths.length]
      if (!before) continue
      const row = ids.slice(end - widths.length, end)
      if (tall !== undefined && !row.every((id, i) => (i === tall ? id === 'tarefas' : SHORT.includes(id))))
        continue
      const lonely = tall === undefined && row.length > 1 && row.includes('tarefas')
      const cost = row.reduce(
        (sum, id, i) => sum + (COST[id][widths[i] as number] as number),
        before.cost + (lonely ? LONELY_TASKS : 0),
      )
      if (cost < found.cost)
        found = {
          cost,
          cells: [...before.cells, ...widths.map((width, i) => ({ width, tall: i === tall }))],
        }
    }
    best.push(found)
  }
  return (best.at(-1) as { cells: Cell[] }).cells
}
