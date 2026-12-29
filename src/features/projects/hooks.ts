import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toast } from '@/components/ui'
import { type ProjectOption } from '@/features/tasks'
import { localDateKey } from '@/lib/dates'
import { useSaveState } from '@/lib/useSaveState'

import {
  fetchMilestones,
  fetchProjects,
  insertMilestone,
  insertProject,
  milestonesKey,
  type MilestonePatch,
  type NewMilestone,
  type NewProject,
  patchMilestone,
  patchProject,
  type ProjectPatch,
  projectsKey,
} from './api'
import { NEW_PROJECT_LIMIT } from './overview'
import { sortMilestones } from './progress'
import { type Milestone, type Project, PROJECT_STATUS_LABELS, type ProjectStatus } from './types'
import { count, dateText } from './words'

export function useProjects() {
  return useQuery({ queryKey: projectsKey, queryFn: fetchProjects })
}

export function useMilestones() {
  return useQuery({ queryKey: milestonesKey, queryFn: fetchMilestones })
}

/** Projetos ativos (não arquivados) como opções para ligar tarefas. */
export function useProjectOptions(): ProjectOption[] {
  const projects = useProjects()
  const milestones = useMilestones()
  return (projects.data ?? [])
    .filter((p) => !p.archived_at)
    .map((p) => ({
      id: p.id,
      name: p.name,
      workspace_id: p.workspace_id,
      milestones: sortMilestones((milestones.data ?? []).filter((m) => m.project_id === p.id)).map((m) => ({
        id: m.id,
        name: m.name,
      })),
    }))
}

function useOptimisticList<T extends { id: string }>(key: readonly unknown[]) {
  const queryClient = useQueryClient()
  return {
    async snapshot() {
      await queryClient.cancelQueries({ queryKey: key })
      return queryClient.getQueryData<T[]>(key)
    },
    set(updater: (list: T[]) => T[]) {
      queryClient.setQueryData<T[]>(key, (list = []) => updater(list))
    },
    restore(previous: T[] | undefined) {
      if (previous) queryClient.setQueryData(key, previous)
    },
    settle() {
      // Só busca de novo quando a fila esvazia, para não piscar estados intermediários.
      if (queryClient.isMutating({ mutationKey: [key[0]] }) <= 1)
        void queryClient.invalidateQueries({ queryKey: key })
    },
  }
}

export function useProjectMutations() {
  const list = useOptimisticList<Project>(projectsKey)
  const queryClient = useQueryClient()

  const create = useMutation({
    mutationKey: ['projects', 'create'],
    mutationFn: (project: NewProject) => insertProject(project),
    onMutate: async ({ links, ...project }) => {
      const previous = await list.snapshot()
      const now = new Date().toISOString()
      list.set((items) => [
        ...items,
        {
          user_id: '',
          description: '',
          status: 'active',
          stack: [],
          links: (links ?? []) as Project['links'],
          wip_limit: null,
          position: 0,
          archived_at: null,
          deleted_at: null,
          created_at: now,
          updated_at: now,
          ...project,
        },
      ])
      return { previous }
    },
    onError: (_e, _v, context) => {
      list.restore(context?.previous)
      toast({ message: 'Não deu para criar o projeto. Tente de novo.' })
    },
    onSettled: list.settle,
  })

  const update = useMutation({
    mutationKey: ['projects', 'update'],
    mutationFn: ({ id, patch }: { id: string; patch: ProjectPatch }) => patchProject(id, patch),
    onMutate: async ({ id, patch: { links, ...patch } }) => {
      const previous = await list.snapshot()
      list.set((items) =>
        items.map((p) =>
          p.id === id ? { ...p, ...patch, ...(links ? { links: links as Project['links'] } : {}) } : p,
        ),
      )
      return { previous }
    },
    onError: (_e, _v, context) => {
      list.restore(context?.previous)
      toast({ message: 'Não deu para salvar o projeto. Tente de novo.' })
    },
    onSettled: (_d, _e, vars) => {
      list.settle()
      // Mudar o espaço do projeto muda o espaço das tarefas no banco.
      if (vars.patch.workspace_id) void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  /** Muda, avisa e oferece voltar ao que era. */
  function change(project: Project, patch: ProjectPatch, message: string) {
    const before = Object.fromEntries(
      Object.keys(patch).map((key) => [key, project[key as keyof Project]]),
    ) as ProjectPatch
    update.mutate({ id: project.id, patch })
    toast({
      message,
      action: { label: 'Desfazer', onClick: () => update.mutate({ id: project.id, patch: before }) },
    })
  }

  /** Cria já com o limite de tarefas em andamento e devolve o id, para abrir a página. */
  function start(name: string, workspaceId: string, description = ''): string {
    const id = crypto.randomUUID()
    create.mutate({
      id,
      name,
      description,
      workspace_id: workspaceId,
      status: 'active',
      wip_limit: NEW_PROJECT_LIMIT,
      position: Date.now(),
    })
    return id
  }

  const setStatus = (project: Project, status: ProjectStatus) =>
    change(project, { status }, `Projeto: ${PROJECT_STATUS_LABELS[status].toLocaleLowerCase('pt-BR')}`)

  const archive = (project: Project) =>
    change(
      project,
      { archived_at: new Date().toISOString() },
      'Projeto arquivado. As tarefas continuam onde estavam',
    )

  /** Volta para a lista, venha de arquivado ou de concluído. */
  const reopen = (project: Project) =>
    change(
      project,
      { archived_at: null, ...(project.status === 'done' ? { status: 'active' } : {}) },
      'Projeto reaberto',
    )

  return { update, start, setStatus, archive, reopen }
}

type MilestoneVars = { id: string; patch: MilestonePatch }

export function useMilestoneMutations() {
  const list = useOptimisticList<Milestone>(milestonesKey)

  const create = useMutation({
    mutationKey: ['milestones', 'create'],
    mutationFn: (milestone: NewMilestone) => insertMilestone(milestone),
    onMutate: async (milestone) => {
      const previous = await list.snapshot()
      const now = new Date().toISOString()
      list.set((items) => [
        ...items,
        {
          user_id: '',
          due_on: null,
          completed_at: null,
          position: 0,
          deleted_at: null,
          created_at: now,
          updated_at: now,
          ...milestone,
        },
      ])
      return { previous }
    },
    onError: (_e, _v, context) => {
      list.restore(context?.previous)
      toast({ message: 'Não deu para criar o marco. Tente de novo.' })
    },
    onSettled: list.settle,
  })

  const update = useMutation({
    mutationKey: ['milestones', 'update'],
    mutationFn: ({ id, patch }: MilestoneVars) => patchMilestone(id, patch),
    onMutate: async ({ id, patch }) => {
      const previous = await list.snapshot()
      list.set((items) =>
        patch.deleted_at
          ? items.filter((m) => m.id !== id)
          : items.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      )
      return { previous }
    },
    onError: (_e, _v, context) => {
      list.restore(context?.previous)
      toast({ message: 'Não deu para salvar o marco. Tente de novo.' })
    },
    onSettled: list.settle,
  })

  const put = (id: string, patch: MilestonePatch) => update.mutate({ id, patch })
  const undo = (onClick: () => void) => ({ label: 'Desfazer', onClick })

  function add(projectId: string, name: string, day: string | null) {
    const id = crypto.randomUUID()
    create.mutate({ id, project_id: projectId, name, due_on: day, position: Date.now() })
    toast({ message: 'Marco criado', detail: name, action: undo(() => put(id, { deleted_at: isoNow() })) })
  }

  /** `open` são as tarefas ainda abertas dele: concluir o marco não mexe nelas. */
  function finish(milestone: Milestone, open: number) {
    put(milestone.id, { completed_at: isoNow() })
    toast({
      message: open
        ? `Marco concluído. ${count(open, 'tarefa continua aberta', 'tarefas continuam abertas')}`
        : 'Marco concluído',
      tone: 'success',
      action: undo(() => put(milestone.id, { completed_at: null })),
    })
  }

  function reopen({ id, completed_at }: Milestone) {
    put(id, { completed_at: null })
    toast({ message: 'Marco reaberto', action: undo(() => put(id, { completed_at })) })
  }

  /** Arrastado na linha do tempo. */
  function moveTo({ id, name, due_on }: Milestone, day: string) {
    if (day === due_on) return
    put(id, { due_on: day })
    toast({
      message: `${name}: agora em ${dateText(day, localDateKey(new Date()))}`,
      action: undo(() => put(id, { due_on })),
    })
  }

  function remove(milestone: Milestone) {
    put(milestone.id, { deleted_at: isoNow() })
    toast({
      message: 'Marco excluído. As tarefas ficaram',
      action: undo(() => {
        // Ele já saiu da lista: volta na hora, sem esperar o servidor.
        list.set((items) =>
          items.some((m) => m.id === milestone.id) ? items : [...items, { ...milestone, deleted_at: null }],
        )
        put(milestone.id, { deleted_at: null })
      }),
    })
  }

  return { update, add, finish, reopen, moveTo, remove }
}

const isoNow = () => new Date().toISOString()

/** "Salvando…", "Salvo" ou erro, ao pé do cartão do marco. */
export const useMilestoneSaveState = (id: string) => useSaveState<MilestoneVars>('milestones', id)
