import { STATUS_LABELS, type TaskStatus } from '@/features/tasks'
import { localDateKey, localTime } from '@/lib/dates'
import { stageOf } from '@/lib/idea-rules'
import { mediumOf } from '@/lib/web-links'

import { rowsOf, textOf } from './format'
import { type Row, type Rows, type TableName } from './tables'

type Cell = string | number | null
type Context = { rows: Rows; timeZone: string; nameOf: (table: TableName, id: unknown) => string }
type Sheet = {
  file: string
  table: TableName
  head: string[]
  /** Uma linha por registro, ou várias (as séries de um treino). */
  read: (row: Row, context: Context) => Cell[] | Cell[][]
}

const number = (value: unknown): number | null => (typeof value === 'number' ? value : null)
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? (value as Record<string, unknown>[]) : []
const yes = (value: unknown) => (value ? 'sim' : '')
const moment = (iso: string, timeZone: string) => {
  if (!iso) return ''
  const at = new Date(iso)
  return `${localDateKey(at, timeZone)} ${localTime(at, timeZone)}`
}
/** Prazo sem hora guarda só o dia, em UTC. */
const due = (row: Row, timeZone: string) =>
  row.has_time ? moment(textOf(row, 'due_at'), timeZone) : textOf(row, 'due_at').slice(0, 10)

const STAGES = { captured: 'Capturada', evaluating: 'Em avaliação', planned: 'Planejada' }
const MEDIA: Record<string, string> = { read: 'Para ler', watch: 'Para ver', listen: 'Para ouvir' }

const SHEETS: Sheet[] = [
  {
    file: 'tarefas',
    table: 'tasks',
    head: ['Tarefa', 'Espaço', 'Projeto', 'Situação', 'Prazo', 'Concluída em', 'Detalhes'],
    read: (row, { nameOf, timeZone }) => [
      textOf(row, 'title'),
      nameOf('workspaces', row.workspace_id),
      nameOf('projects', row.project_id),
      STATUS_LABELS[textOf(row, 'status') as TaskStatus] ?? '',
      due(row, timeZone),
      moment(textOf(row, 'completed_at'), timeZone),
      textOf(row, 'notes'),
    ],
  },
  {
    file: 'calendario',
    table: 'events',
    head: ['Evento', 'Espaço', 'Começa', 'Termina', 'Local', 'Detalhes'],
    read: (row, { nameOf, timeZone }) => [
      textOf(row, 'title'),
      nameOf('workspaces', row.workspace_id),
      textOf(row, 'starts_on') || moment(textOf(row, 'starts_at'), timeZone),
      textOf(row, 'ends_on') || moment(textOf(row, 'ends_at'), timeZone),
      textOf(row, 'location'),
      textOf(row, 'notes'),
    ],
  },
  {
    file: 'ideias',
    table: 'ideas',
    head: [
      'Ideia',
      'Espaço',
      'Etapa',
      'Anotada em',
      'Para quem é',
      'O que falta descobrir',
      'Primeiro passo',
      'Detalhes',
    ],
    read: (row, { nameOf, timeZone }) => [
      textOf(row, 'title'),
      nameOf('workspaces', row.workspace_id),
      STAGES[
        stageOf({
          stage: textOf(row, 'stage'),
          for_whom: textOf(row, 'for_whom'),
          to_find_out: textOf(row, 'to_find_out'),
          first_step: textOf(row, 'first_step'),
        })
      ],
      moment(textOf(row, 'created_at'), timeZone),
      textOf(row, 'for_whom'),
      textOf(row, 'to_find_out'),
      textOf(row, 'first_step'),
      textOf(row, 'notes'),
    ],
  },
  {
    file: 'biblioteca',
    table: 'saved_links',
    head: ['Título', 'Endereço', 'Tipo', 'Espaço', 'Guardado em', 'Lido em', 'O que ficou', 'Detalhes'],
    read: (row, { nameOf, timeZone }) => [
      textOf(row, 'title'),
      textOf(row, 'url'),
      row.kind === 'shortcut'
        ? 'Atalho'
        : (MEDIA[textOf(row, 'medium') || mediumOf(textOf(row, 'url'))] ?? ''),
      nameOf('workspaces', row.workspace_id),
      moment(textOf(row, 'created_at'), timeZone),
      moment(textOf(row, 'read_at'), timeZone),
      textOf(row, 'takeaway'),
      textOf(row, 'notes'),
    ],
  },
  {
    file: 'habitos',
    table: 'habit_logs',
    head: ['Dia', 'Hábito'],
    read: (row, { nameOf }) => [textOf(row, 'day'), nameOf('habits', row.habit_id)],
  },
  {
    file: 'treinos',
    table: 'workout_sessions',
    head: ['Treino', 'Começou', 'Terminou', 'Exercício', 'Série', 'Repetições', 'Carga (kg)'],
    read: (row, { timeZone }) => {
      const own = [
        textOf(row, 'name'),
        moment(textOf(row, 'started_at'), timeZone),
        moment(textOf(row, 'finished_at'), timeZone),
      ]
      return list(row.entries).map((set) => [
        ...own,
        String(set.name ?? ''),
        number(set.n),
        number(set.reps),
        number(set.kg),
      ])
    },
  },
  {
    file: 'alimentacao',
    table: 'food_entries',
    head: ['Dia', 'Refeição', 'Prato', 'Comeu', 'Calorias', 'Proteína (g)', 'Carboidrato (g)', 'Gordura (g)'],
    read: (row, { nameOf }) => [
      textOf(row, 'day'),
      nameOf('food_meals', row.meal_id),
      textOf(row, 'name') || nameOf('food_dishes', row.dish_id),
      yes(row.eaten_at),
      number(row.kcal),
      number(row.protein),
      number(row.carbs),
      number(row.fat),
    ],
  },
  {
    file: 'estudos',
    table: 'study_sessions',
    head: ['Curso', 'Começou', 'Terminou', 'Minutos'],
    read: (row, { nameOf, timeZone }) => {
      const spent = Date.parse(textOf(row, 'finished_at')) - Date.parse(textOf(row, 'started_at'))
      return [
        nameOf('study_courses', row.course_id),
        moment(textOf(row, 'started_at'), timeZone),
        moment(textOf(row, 'finished_at'), timeZone),
        Number.isFinite(spent) ? Math.round((spent - Number(row.paused_ms ?? 0)) / 60_000) : null,
      ]
    },
  },
  {
    file: 'lancamentos',
    table: 'finance_entries',
    head: ['Dia', 'Descrição', 'Entrada ou saída', 'Valor (R$)', 'Categoria', 'Conta ou cartão', 'Parcela'],
    read: (row, { nameOf }) => [
      textOf(row, 'day'),
      textOf(row, 'description'),
      row.kind === 'in' ? 'Entrada' : 'Saída',
      Number(row.amount_cents) / 100,
      nameOf('finance_categories', row.category_id),
      nameOf('finance_accounts', row.account_id),
      row.installments ? `${String(row.installment)} de ${String(row.installments)}` : '',
    ],
  },
  {
    file: 'contas',
    table: 'finance_bills',
    head: ['Conta', 'Entrada ou saída', 'Valor (R$)', 'Primeiro dia', 'A cada quantos meses', 'Último dia'],
    read: (row) => [
      textOf(row, 'name'),
      row.kind === 'in' ? 'Entrada' : 'Saída',
      Number(row.amount_cents) / 100,
      textOf(row, 'starts_on'),
      number(row.every_months),
      textOf(row, 'ends_on'),
    ],
  },
]

/** Texto que começa com sinal de conta viraria fórmula ao abrir na planilha. */
const FORMULA = /^[=+\-@\t\r]/

function cell(value: Cell): string {
  if (value === null) return ''
  if (typeof value === 'number') return String(value).replace('.', ',')
  const safe = FORMULA.test(value) ? `'${value}` : value
  return /[;"\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Ponto e vírgula e a marca de UTF-8: é como o Excel em português abre certo com dois cliques. */
export const csv = (table: Cell[][]): string =>
  `\ufeff${table.map((line) => line.map(cell).join(';')).join('\r\n')}\r\n`

/** Uma planilha por assunto, só com o que está vivo. Assunto vazio não vira arquivo. */
export function sheetsOf(rows: Rows, timeZone: string): { path: string; data: string }[] {
  const names = new Map<string, Map<string, string>>()
  const nameOf: Context['nameOf'] = (table, id) => {
    if (typeof id !== 'string') return ''
    let known = names.get(table)
    if (!known) {
      known = new Map(rowsOf(rows, table).map((row) => [row.id, textOf(row, 'name')]))
      names.set(table, known)
    }
    return known.get(id) ?? ''
  }
  // A parte de uma tarefa excluída e o dia de um hábito excluído estão com eles na lixeira.
  const trashed = new Set(
    [...rowsOf(rows, 'tasks'), ...rowsOf(rows, 'habits')]
      .filter((row) => row.deleted_at)
      .map((row) => row.id),
  )
  const alive = (row: Row) =>
    !row.deleted_at && !trashed.has(textOf(row, 'parent_id')) && !trashed.has(textOf(row, 'habit_id'))
  return SHEETS.flatMap(({ file, table, head, read }) => {
    const lines = rowsOf(rows, table)
      .filter(alive)
      .flatMap((row): Cell[][] => {
        const got = read(row, { rows, timeZone, nameOf })
        return Array.isArray(got[0]) ? (got as Cell[][]) : got.length ? [got as Cell[]] : []
      })
    return lines.length ? [{ path: `planilhas/${file}.csv`, data: csv([head, ...lines]) }] : []
  })
}
