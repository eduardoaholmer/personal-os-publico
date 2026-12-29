import { type ModuleId, MODULES } from '@/components/modules'
import { dayAndMonth } from '@/lib/dates'

import { type Plan } from './compare'
import { rowsOf, textOf } from './format'
import { type Row, type TableName, TABLES } from './tables'

export type Cell = 'same' | 'missing' | 'different'
export type ModuleSummary = {
  module: ModuleId
  /** Itens vivos no app hoje. */
  inApp: number
  /** Dos diferentes, quantos o app tem na lixeira. */
  trashed: number
  missing: string[]
  different: string[]
  /** Os itens em ordem de criação; com muitos, cada quadrinho vale vários. */
  cells: Cell[]
}

/** Quantos quadrinhos cabem sem a parede virar a tela inteira. */
const MOST_CELLS = 216
const QUIET: TableName[] = ['entity_links', 'widget_layouts']

function nameOf(table: TableName, row: Row, { copy, app }: Plan): string {
  const lookup = (to: TableName, column: string) => {
    const id = textOf(row, column)
    const found = [...rowsOf(app, to), ...rowsOf(copy, to)].find((other) => other.id === id)
    return textOf(found, 'name')
  }
  const own =
    textOf(row, 'title') || textOf(row, 'name') || textOf(row, 'question') || textOf(row, 'description')
  const day = textOf(row, 'day') || textOf(row, 'started_at').slice(0, 10)
  const base =
    own ||
    (table === 'habit_logs'
      ? lookup('habits', 'habit_id')
      : table === 'study_sessions'
        ? lookup('study_courses', 'course_id')
        : table === 'food_entries'
          ? lookup('food_dishes', 'dish_id') || lookup('food_meals', 'meal_id')
          : table === 'finance_entries'
            ? lookup('finance_categories', 'category_id')
            : textOf(row, 'content').slice(0, 40)) ||
    'Sem nome'
  return day ? `${base} (${dayAndMonth(day)})` : base
}

/** O que mudou em cada módulo, na ordem do app. Módulo em que nada falta fica de fora da lista. */
export function summarize(plan: Plan): ModuleSummary[] {
  const modules = new Map<ModuleId, ModuleSummary>()
  const dated = new Map<ModuleId, { at: string; cell: Cell }[]>()
  for (const { name, missing, different } of plan.tables) {
    if (QUIET.includes(name)) continue
    const { module } = TABLES.find((table) => table.name === name) ?? {}
    if (!module) continue
    const summary = modules.get(module) ?? {
      module,
      inApp: 0,
      trashed: 0,
      missing: [],
      different: [],
      cells: [],
    }
    const cells = dated.get(module) ?? []
    modules.set(module, summary)
    dated.set(module, cells)
    const odd = new Set(different.map(({ app }) => app.id))
    const here = rowsOf(plan.app, name).filter((row) => !row.deleted_at)
    summary.inApp += here.length
    summary.missing.push(...missing.map((row) => nameOf(name, row, plan)))
    summary.different.push(
      ...different.map(({ file, app }) => nameOf(name, file, plan) + (app.deleted_at ? ', na lixeira' : '')),
    )
    for (const row of here)
      cells.push({ at: textOf(row, 'created_at'), cell: odd.has(row.id) ? 'different' : 'same' })
    summary.trashed += different.filter(({ app }) => app.deleted_at).length
    // Os da lixeira do app não estão entre os vivos, mas têm o seu lugar.
    for (const { app } of different)
      if (app.deleted_at) cells.push({ at: textOf(app, 'created_at'), cell: 'different' })
    for (const row of missing) cells.push({ at: textOf(row, 'created_at'), cell: 'missing' })
  }
  const order = Object.keys(MODULES) as ModuleId[]
  return [...modules.values()]
    .filter((summary) => summary.missing.length || summary.different.length)
    .map((summary) => ({ ...summary, cells: squeeze(dated.get(summary.module) ?? []) }))
    .sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module))
}

/** Com mais itens que quadrinhos, cada um vale vários, e mostra o mais importante deles. */
function squeeze(items: { at: string; cell: Cell }[]): Cell[] {
  const cells = items.sort((a, b) => a.at.localeCompare(b.at)).map((item) => item.cell)
  const each = Math.ceil(cells.length / MOST_CELLS)
  if (each <= 1) return cells
  return Array.from({ length: Math.ceil(cells.length / each) }, (_, i) => {
    const group = cells.slice(i * each, (i + 1) * each)
    return group.includes('missing') ? 'missing' : group.includes('different') ? 'different' : 'same'
  })
}
