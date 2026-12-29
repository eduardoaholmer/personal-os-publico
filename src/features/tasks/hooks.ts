import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { toast } from '@/components/ui'
import { localDateKey, localTime, relativeDayLabel, zonedToUtc } from '@/lib/dates'
import { nextOccurrence } from '@/lib/recurrence'
import { useSaveState } from '@/lib/useSaveState'

import {
  fetchDoneSince,
  fetchSavedViews,
  fetchTasks,
  fetchTasksById,
  insertSavedView,
  insertTask,
  type NewTask,
  newTaskRow,
  patchTask,
  savedViewsKey,
  type TaskPatch,
  tasksKey,
  trashSavedView,
} from './api'
import { dueDay, groupOf, movedTo } from './grouping'
import { type SavedView, type Task, type TaskFilters } from './types'

export function useTasks() {
  return useQuery({ queryKey: tasksKey, queryFn: fetchTasks })
}

/**
 * Acha uma tarefa citada em outra tela, mesmo concluída há tempo: a lista guarda só as recentes, e o
 * resto é pedido à parte. `null` é tarefa que não existe mais; `undefined`, ainda não dá para saber.
 */
export function useTaskFinder(cited: string[]): (id: string) => Task | null | undefined {
  const { data } = useTasks()
  const listed = useMemo(() => new Map((data ?? []).map((task) => [task.id, task])), [data])
  const missing = data ? [...new Set(cited)].filter((id) => !listed.has(id)).sort() : []
  const others = useQuery({
    queryKey: [...tasksKey, 'cited', missing],
    queryFn: () => fetchTasksById(missing),
    enabled: missing.length > 0,
    placeholderData: keepPreviousData,
  })
  const { data: found, isPlaceholderData: stale } = others
  return useCallback(
    (id: string) => {
      const task = listed.get(id) ?? found?.find((other) => other.id === id)
      if (task) return task.deleted_at ? null : task
      return found && !stale ? null : undefined
    },
    [found, listed, stale],
  )
}

/** Concluídas desde um dia, também as que já saíram da lista. O que mudou agora vem de `useTasks`. */
export function useDoneSince(day: string, timeZone: string) {
  return useQuery({
    queryKey: [...tasksKey, 'done', day],
    queryFn: () => fetchDoneSince(zonedToUtc(day, '00:00', timeZone).toISOString()),
  })
}

/**
 * Quantas tarefas abertas estão atrasadas ou são para hoje, entre as que passam no
 * filtro dado (espaço ativo e filtro global). Vai no contador da sidebar.
 */
export function useFocusCount(
  include: (task: Task) => boolean,
  timeZone: string,
  now: Date,
): number | undefined {
  const { data } = useTasks()
  if (!data) return undefined
  const today = localDateKey(now, timeZone)
  return data.filter((t) => {
    if (t.parent_id || t.deleted_at || t.completed_at || !include(t)) return false
    const group = groupOf(t, today, timeZone)
    return group === 'overdue' || group === 'today'
  }).length
}

/**
 * Todas as mutações de tarefa aparecem na hora e voltam atrás se o servidor recusar. A
 * ordem de envio é da fila (outbox): esperar aqui deixaria a segunda mudança só na memória,
 * e fechar o app nesse meio-tempo a perderia.
 */

type UpdateVars = { id: string; patch: TaskPatch }

/** O PR é do repositório de um projeto: quando a tarefa muda de projeto, o banco desfaz a ligação. */
const withoutPull = (task: Task, patch: TaskPatch): TaskPatch =>
  patch.project_id !== undefined && patch.project_id !== task.project_id
    ? { pull_number: null, pull_answered: false }
    : {}

export function useTaskMutations() {
  const queryClient = useQueryClient()

  async function snapshot() {
    await queryClient.cancelQueries({ queryKey: tasksKey })
    return queryClient.getQueryData<Task[]>(tasksKey)
  }
  function restore(previous: Task[] | undefined) {
    if (previous) queryClient.setQueryData(tasksKey, previous)
  }
  function settle() {
    // Só busca de novo quando a fila esvazia, para não piscar estados intermediários.
    if (queryClient.isMutating({ mutationKey: ['tasks'] }) <= 1)
      void queryClient.invalidateQueries({ queryKey: tasksKey })
  }

  const create = useMutation({
    mutationKey: ['tasks', 'create'],
    mutationFn: (task: NewTask) => insertTask(task),
    onMutate: async (task) => {
      const previous = await snapshot()
      const optimistic = newTaskRow(task)
      queryClient.setQueryData<Task[]>(tasksKey, (list = []) => [...list, optimistic])
      return { previous }
    },
    onError: (_error, _task, context) => restore(context?.previous),
    onSettled: settle,
  })

  const update = useMutation({
    mutationKey: ['tasks', 'update'],
    mutationFn: ({ id, patch }: UpdateVars) => patchTask(id, patch),
    onMutate: async ({ id, patch }) => {
      const previous = await snapshot()
      queryClient.setQueryData<Task[]>(tasksKey, (list = []) =>
        list.map((task) => (task.id === id ? { ...task, ...withoutPull(task, patch), ...patch } : task)),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => restore(context?.previous),
    onSettled: settle,
  })

  /**
   * Concluir: risca na hora, cria a próxima se for recorrente e oferece "Desfazer". `message` troca o
   * "Tarefa concluída" quando há algo melhor a dizer.
   */
  function complete(task: Task, timeZone: string, options: { silent?: boolean; message?: string } = {}) {
    const now = new Date()
    const previous: TaskPatch = { status: task.status, completed_at: task.completed_at }
    update.mutate(
      { id: task.id, patch: { status: 'done', completed_at: now.toISOString() } },
      { onError: () => toast({ message: 'Não deu para concluir a tarefa. Tente de novo.' }) },
    )

    let spawned: NewTask | undefined
    const due = dueDay(task, timeZone)
    if (task.recurrence && task.due_at && due && !task.parent_id) {
      const today = localDateKey(now, timeZone)
      const next = nextOccurrence(task.recurrence, due, today)
      if (next) {
        spawned = {
          id: crypto.randomUUID(),
          workspace_id: task.workspace_id,
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          recurrence: task.recurrence,
          has_time: task.has_time,
          due_at: task.has_time
            ? zonedToUtc(next, localTime(new Date(task.due_at), timeZone), timeZone).toISOString()
            : `${next}T00:00:00.000Z`,
          position: task.position,
          project_id: task.project_id,
          milestone_id: task.milestone_id,
          ...(task.course_id ? { course_id: task.course_id } : {}),
          ...(typeof task.remind_before === 'number' ? { remind_before: task.remind_before } : {}),
          ...(typeof task.remind_before_2 === 'number' ? { remind_before_2: task.remind_before_2 } : {}),
        }
        create.mutate(spawned)
      }
    }
    if (options.silent) return

    const nextLabel = spawned?.due_at
      ? relativeDayLabel(dueDay(spawned as Task, timeZone) ?? '', localDateKey(now, timeZone))
      : null
    toast({
      message: nextLabel
        ? `Tarefa concluída. Próxima: ${nextLabel.toLocaleLowerCase('pt-BR')}.`
        : (options.message ?? 'Tarefa concluída.'),
      action: {
        label: 'Desfazer',
        onClick: () => {
          update.mutate({ id: task.id, patch: previous })
          if (spawned) update.mutate({ id: spawned.id, patch: { deleted_at: new Date().toISOString() } })
        },
      },
    })
  }

  function reopen(task: Task) {
    update.mutate({ id: task.id, patch: { status: 'todo', completed_at: null } })
  }

  /**
   * Remarcar uma ou várias para o mesmo dia (null = sem data), com um "Desfazer" só. Quem avisa por
   * conta própria pede `silent` e recebe o que desfaz. Com `now`, o horário que já passou sai.
   */
  function reschedule(
    list: Task[],
    day: string | null,
    timeZone: string,
    options: { silent?: boolean; now?: Date } = {},
  ): () => void {
    for (const task of list) update.mutate({ id: task.id, patch: movedTo(task, day, timeZone, options.now) })
    const undo = () => {
      for (const task of list)
        update.mutate({
          id: task.id,
          patch: {
            due_at: task.due_at,
            has_time: task.has_time,
            ...(task.recurrence ? { recurrence: task.recurrence } : {}),
            ...(typeof task.remind_before === 'number' ? { remind_before: task.remind_before } : {}),
            ...(typeof task.remind_before_2 === 'number' ? { remind_before_2: task.remind_before_2 } : {}),
          },
        })
    }
    if (options.silent) return undo
    const when = day
      ? relativeDayLabel(day, localDateKey(new Date(), timeZone)).toLocaleLowerCase('pt-BR')
      : null
    const subject = list.length === 1 ? 'Tarefa' : `${list.length} tarefas`
    const plural = list.length === 1 ? '' : 's'
    toast({
      message: when ? `${subject} remarcada${plural} para ${when}.` : `${subject} sem data.`,
      action: { label: 'Desfazer', onClick: undo },
    })
    return undo
  }

  function remove(task: Task) {
    update.mutate({ id: task.id, patch: { deleted_at: new Date().toISOString() } })
    toast({
      message: 'Tarefa excluída.',
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: task.id, patch: { deleted_at: null } }),
      },
    })
  }

  return { create, update, complete, reopen, reschedule, remove }
}

/** "Salvando…", "Salvo" ou erro, ao pé do painel da tarefa. */
export const useTaskSaveState = (id: string) => useSaveState<UpdateVars>('tasks', id)

export function useSavedViews() {
  return useQuery({ queryKey: savedViewsKey, queryFn: fetchSavedViews })
}

export function useSavedViewMutations() {
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (view: { id: string; name: string; filters: TaskFilters; position: number }) =>
      insertSavedView(view),
    onMutate: async (view) => {
      await queryClient.cancelQueries({ queryKey: savedViewsKey })
      const previous = queryClient.getQueryData<SavedView[]>(savedViewsKey)
      const now = new Date().toISOString()
      queryClient.setQueryData<SavedView[]>(savedViewsKey, (list = []) => [
        ...list,
        {
          ...view,
          user_id: '',
          entity: 'tasks',
          filters: view.filters,
          deleted_at: null,
          created_at: now,
          updated_at: now,
        },
      ])
      return { previous }
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(savedViewsKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: savedViewsKey }),
  })
  const remove = useMutation({
    mutationFn: (id: string) => trashSavedView(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: savedViewsKey })
      const previous = queryClient.getQueryData<SavedView[]>(savedViewsKey)
      queryClient.setQueryData<SavedView[]>(savedViewsKey, (list = []) => list.filter((v) => v.id !== id))
      return { previous }
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(savedViewsKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: savedViewsKey }),
  })
  return { create, remove }
}
