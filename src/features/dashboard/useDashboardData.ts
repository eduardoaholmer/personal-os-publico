import { useMemo } from 'react'

import { useNotes } from '@/features/notes'
import { useTimeZone } from '@/features/profile'
import { projectProgress, sortMilestones, useMilestones, useProjects } from '@/features/projects'
import { groupOf, type Task, type TaskPriority, useTasks } from '@/features/tasks'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { addDays, localDateKey } from '@/lib/dates'
import { useNow } from '@/lib/useNow'

const RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 }

/** Atrasadas primeiro, depois prioridade e prazo. */
export function compareFocus(today: string, timeZone: string) {
  return (a: Task, b: Task) => {
    const late =
      Number(groupOf(b, today, timeZone) === 'overdue') - Number(groupOf(a, today, timeZone) === 'overdue')
    return (
      late ||
      RANK[a.priority as TaskPriority] - RANK[b.priority as TaskPriority] ||
      (a.due_at ?? '9').localeCompare(b.due_at ?? '9') ||
      a.position - b.position
    )
  }
}

/**
 * Tudo o que o dashboard mostra, derivado dos mesmos caches das telas de tarefas, projetos
 * e notas: o que muda lá aparece aqui sem recarregar. Respeita o filtro de espaço.
 */
export function useDashboardData() {
  const now = useNow(30_000)
  const timeZone = useTimeZone()
  const tasksQuery = useTasks()
  const projectsQuery = useProjects()
  const milestonesQuery = useMilestones()
  const notesQuery = useNotes()
  const workspaces = useActiveWorkspaces()
  const { matches } = useWorkspaceFilter()
  const today = localDateKey(now, timeZone)

  const data = useMemo(() => {
    const wsById = new Map(
      workspaces.active.map((w) => [w.id, { id: w.id, name: w.name, dotClass: colorOf(w.color).dot }]),
    )
    const inScope = (id: string) => wsById.has(id) && matches(id)
    const allTasks = tasksQuery.data ?? []
    const tasks = allTasks.filter((t) => !t.deleted_at && inScope(t.workspace_id))
    const top = tasks.filter((t) => !t.parent_id)
    const open = top.filter((t) => !t.completed_at)
    const overdue = open.filter((t) => groupOf(t, today, timeZone) === 'overdue')
    const dueToday = open.filter((t) => groupOf(t, today, timeZone) === 'today')
    const focus = [...overdue, ...dueToday].sort(compareFocus(today, timeZone))
    const doneOn = (t: Task) => (t.completed_at ? localDateKey(new Date(t.completed_at), timeZone) : null)
    const doneToday = top
      .filter((t) => doneOn(t) === today)
      .sort((a, b) => (b.completed_at as string).localeCompare(a.completed_at as string))
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
    const doneByDay = days.map((d) => top.filter((t) => doneOn(t) === d).length)
    const doneWeek = doneByDay.reduce((a, b) => a + b, 0)
    const doneLastWeek = top.filter((t) => {
      const d = doneOn(t)
      return d !== null && d >= addDays(today, -13) && d <= addDays(today, -7)
    }).length

    const milestones = (milestonesQuery.data ?? []).filter((m) => !m.deleted_at)
    const projects = (projectsQuery.data ?? [])
      .filter((p) => !p.archived_at && !p.deleted_at && p.status !== 'done' && inScope(p.workspace_id))
      .sort((a, b) => a.position - b.position)
      .map((project) => ({
        project,
        progress: projectProgress(project.id, milestones, allTasks),
        /** Os marcos na ordem, feitos ou não: um traço para cada. */
        marks: sortMilestones(milestones.filter((m) => m.project_id === project.id)).map((m) =>
          Boolean(m.completed_at),
        ),
      }))

    const notes = (notesQuery.data ?? [])
      .filter((n) => !n.deleted_at && inScope(n.workspace_id))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))

    const subtasksOf = (id: string) => {
      const subs = tasks.filter((t) => t.parent_id === id)
      return { done: subs.filter((s) => s.completed_at).length, total: subs.length }
    }
    const projectNames = new Map((projectsQuery.data ?? []).map((p) => [p.id, p.name]))

    return {
      wsById,
      open,
      overdue,
      dueToday,
      focus,
      doneToday,
      doneByDay,
      doneWeek,
      doneLastWeek,
      projects,
      notes,
      subtasksOf,
      projectNames,
    }
  }, [
    matches,
    milestonesQuery.data,
    notesQuery.data,
    projectsQuery.data,
    tasksQuery.data,
    timeZone,
    today,
    workspaces.active,
  ])

  return {
    ...data,
    now,
    today,
    timeZone,
    queries: { tasks: tasksQuery, projects: projectsQuery, milestones: milestonesQuery, notes: notesQuery },
  }
}

export type DashboardData = ReturnType<typeof useDashboardData>
export type ProjectView = DashboardData['projects'][number]
