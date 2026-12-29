import { type ModuleId } from '@/components/modules'
import { type IconNote } from '@/components/ui'

/** Cada tabela que passa pela lixeira. A lista do banco (`private.trash_tables`) é a mesma. */
export type TrashKind =
  | 'tasks'
  | 'saved_views'
  | 'events'
  | 'projects'
  | 'project_decisions'
  | 'project_files'
  | 'milestones'
  | 'notes'
  | 'note_folders'
  | 'ideas'
  | 'saved_links'
  | 'habits'
  | 'goals'
  | 'workouts'
  | 'workout_sessions'
  | 'food_dishes'
  | 'study_courses'
  | 'study_sessions'
  | 'workspaces'
  | 'finance_accounts'
  | 'finance_categories'
  | 'finance_bills'
  | 'finance_entries'

export type TrashExtra = {
  /** De onde saiu e para onde volta. */
  project?: string | null
  parent?: string | null
  course?: string | null
  category?: string | null
  /** O que volta junto: subtarefas, dias marcados, notas da pasta. */
  count?: number
  /** O espaço dele também foi excluído. */
  space_gone?: boolean
}

/** Um item como o banco devolve. */
export type TrashRow = {
  kind: TrashKind
  id: string
  workspace_id: string | null
  deleted_at: string
  expires_at: string
  item: Record<string, unknown>
  extra: TrashExtra
}

/** O mesmo item pronto para a tela. */
export type TrashItem = {
  key: string
  row: TrashRow
  module: ModuleId
  Icon: typeof IconNote
  /** "Tarefa", "Hábito". */
  type: string
  /** "Excluída" ou "Excluído". */
  gone: string
  title: string
  snippet: string
  /** Onde ele reaparece. */
  place: string
  /** "Volta para Reforma", "Voltam junto 3 subtarefas". */
  returns: string[]
  /** O que continua no app mesmo que ele seja excluído de vez. */
  stays: string | null
  deletedOn: string
  /** Dias até sumir: 0 é hoje. */
  left: number
  /** 0 acabou de cair; 1 está na beirada. */
  age: number
}
