import { type Json } from '@/lib/database.types'
import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type SavedView, type Task, type TaskFilters } from './types'

export const tasksKey = ['tasks'] as const
export const savedViewsKey = ['saved_views', 'tasks'] as const

/**
 * Concluídas há mais que isso saem do cache da lista (continuam no banco). Duas semanas e um dia:
 * a revisão semanal mostra o que foi feito nesta semana e na passada, também sem internet.
 */
const RECENT_DONE_MS = 15 * 86_400_000

/**
 * Tarefas abertas, as concluídas nos últimos dias, todas as subtarefas e todas as
 * tarefas de projetos (para o progresso "1 de 3" e "14 de 23" não mentir).
 */
export async function fetchTasks(): Promise<Task[]> {
  const supabase = getSupabase()
  const since = new Date(Date.now() - RECENT_DONE_MS).toISOString()
  const base = () => supabase.from('tasks').select('*').is('deleted_at', null)
  const results = await Promise.all([
    base().is('completed_at', null),
    base().gte('completed_at', since),
    base().not('parent_id', 'is', null),
    base().not('project_id', 'is', null),
  ])
  const byId = new Map<string, Task>()
  for (const result of results) {
    if (result.error) throw result.error
    for (const task of result.data ?? []) byId.set(task.id, task)
  }
  return overlay('tasks', [...byId.values()], (payload) => newTaskRow(payload as NewTask))
}

/** Concluídas de `since` para cá, sem as subtarefas: para contar semanas que a lista já não guarda. */
export const fetchDoneSince = (since: string): Promise<Task[]> =>
  fetchAll((from, to) =>
    getSupabase()
      .from('tasks')
      .select('*')
      .is('deleted_at', null)
      .is('parent_id', null)
      .gte('completed_at', since)
      .order('completed_at')
      .order('id')
      .range(from, to),
  )

const PER_REQUEST = 100

/** Tarefas fora da lista (concluídas há tempo ou excluídas) que outra tela ainda cita. */
export async function fetchTasksById(ids: string[]): Promise<Task[]> {
  const parts: string[][] = []
  for (let i = 0; i < ids.length; i += PER_REQUEST) parts.push(ids.slice(i, i + PER_REQUEST))
  const results = await Promise.all(
    parts.map((part) => getSupabase().from('tasks').select('*').in('id', part)),
  )
  return results.flatMap((result) => {
    if (result.error) throw result.error
    return result.data ?? []
  })
}

export type NewTask = Pick<Task, 'id' | 'workspace_id' | 'title'> &
  Partial<
    Pick<
      Task,
      | 'parent_id'
      | 'project_id'
      | 'milestone_id'
      | 'course_id'
      | 'due_at'
      | 'has_time'
      | 'priority'
      | 'recurrence'
      | 'remind_before'
      | 'remind_before_2'
      | 'notes'
      | 'position'
      | 'status'
    >
  >

/** A tarefa completa como o banco a criaria (defaults das colunas). Serve à tela otimista. */
export function newTaskRow(task: NewTask): Task {
  const now = new Date().toISOString()
  return {
    user_id: '',
    project_id: null,
    milestone_id: null,
    course_id: null,
    parent_id: null,
    notes: '',
    status: 'todo',
    priority: 'medium',
    due_at: null,
    has_time: false,
    remind_at: null,
    remind_before: null,
    remind_before_2: null,
    recurrence: null,
    calendar: null,
    pull_number: null,
    pull_answered: false,
    position: 0,
    completed_at: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...task,
  }
}

export async function insertTask(task: NewTask): Promise<Task> {
  const row = await queueInsert('tasks', task)
  return { ...newTaskRow(task), ...(row as Partial<Task>) }
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | 'title'
    | 'pull_number'
    | 'pull_answered'
    | 'notes'
    | 'status'
    | 'priority'
    | 'due_at'
    | 'has_time'
    | 'recurrence'
    | 'remind_before'
    | 'remind_before_2'
    | 'calendar'
    | 'workspace_id'
    | 'project_id'
    | 'milestone_id'
    | 'course_id'
    | 'position'
    | 'completed_at'
    | 'deleted_at'
  >
>

export async function patchTask(id: string, patch: TaskPatch): Promise<Task> {
  return (await queueUpdate('tasks', id, patch)) as Task
}

export async function fetchSavedViews(): Promise<SavedView[]> {
  const { data, error } = await getSupabase()
    .from('saved_views')
    .select('*')
    .eq('entity', 'tasks')
    .is('deleted_at', null)
    .order('position', { ascending: true })
  if (error) throw error
  return overlay('saved_views', data)
}

export async function insertSavedView(view: {
  id: string
  name: string
  filters: TaskFilters
  position: number
}): Promise<SavedView> {
  const row = { ...view, entity: 'tasks', filters: view.filters as NonNullable<Json> }
  return (await queueInsert('saved_views', row, view.name)) as SavedView
}

export async function trashSavedView(id: string): Promise<void> {
  await queueUpdate('saved_views', id, { deleted_at: new Date().toISOString() })
}
