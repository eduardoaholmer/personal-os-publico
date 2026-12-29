import { type Tables } from '@/lib/database.types'

export type Task = Tables<'tasks'>
export type SavedView = Tables<'saved_views'>

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high'

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'A fazer',
  doing: 'Em andamento',
  review: 'Em revisão',
  done: 'Concluída',
}

/** Prioridade sempre com seta e texto: estado nunca só por cor. */
export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: '↑ Alta',
  medium: '→ Média',
  low: '↓ Baixa',
}

export type DueFilter = 'overdue' | 'today' | 'focus' | 'none'

/** Filtros guardados numa visualização (saved_views.filters). */
export type TaskFilters = {
  workspace_id?: string
  priority?: TaskPriority[]
  status?: TaskStatus[]
  /** Só nas visualizações salvas antes de Hoje e Atrasadas virarem grupos da lista. */
  due?: DueFilter
}

/** Visualização em uso: uma das fixas ou uma salva. */
export type ViewId = 'all' | 'high' | 'moving' | `saved:${string}`

/** Curso como as tarefas e a agenda precisam: para ligar prova, entrega e bloco de estudo. */
export type CourseOption = { id: string; name: string; workspace_id: string; archived: boolean }

/** Projeto como a tela de tarefas precisa: para ligar tarefa a projeto e marco. */
export type ProjectOption = {
  id: string
  name: string
  workspace_id: string
  milestones: Array<{ id: string; name: string }>
}
