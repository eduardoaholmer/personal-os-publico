import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import {
  projectProgress,
  useDecisionActions,
  useMilestones,
  useProjectMutations,
  useProjects,
} from '@/features/projects'
import { useTaskFinder, useTaskMutations, useTasks } from '@/features/tasks'
import { useSpaces } from '@/features/workspaces'
import { localDateKey } from '@/lib/dates'
import { answerOf, answersAsText, answersIn, type IdeaAnswer } from '@/lib/idea-rules'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import { fetchIdeas, type IdeaPatch, ideasKey, insertIdea, type NewIdea, newIdeaRow, patchIdea } from './api'
import { inHand, isOpen, QUIET_DAYS, stuckIdeas } from './line'
import { type Idea } from './types'
import { count } from './words'

export const useIdeas = () => useQuery({ queryKey: ideasKey, queryFn: fetchIdeas })

/** As ideias do espaço escolhido, prontas para a tela e para o dashboard. */
export function useIdeaOverview() {
  const timeZone = useTimeZone()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const query = useIdeas()
  const { spaces, inScope, filtered, home } = useSpaces()

  const lists = useMemo(() => {
    const mine = (query.data ?? []).filter(inScope)
    const open = mine.filter(isOpen)
    const stuck = stuckIdeas(open, today, timeZone)
    return {
      open,
      stuck,
      /** A que fica na mão enquanto ninguém escolhe outra. */
      next: inHand(open, stuck),
      became: mine
        .filter((i) => !isOpen(i))
        .sort((a, b) => (b.became_at as string).localeCompare(a.became_at as string)),
    }
  }, [inScope, query.data, timeZone, today])

  return {
    ...lists,
    spaces,
    home,
    filtered,
    today,
    timeZone,
    isPending: query.isPending,
    isError: query.isError && !query.data,
    refetch: () => void query.refetch(),
  }
}
export type IdeaOverview = ReturnType<typeof useIdeaOverview>

export function useIdeaMutations() {
  return useRows<Idea, NewIdea, IdeaPatch>({
    key: ideasKey,
    toRow: newIdeaRow,
    insert: insertIdea,
    patch: patchIdea,
  })
}

/** Tarefa nova vai para o fim da lista. */
const atEnd = () => Date.now()

const PROJECT_NAME = 120
const PROJECT_TEXT = 2000

/** O que se faz com uma ideia. Tudo aparece na hora e volta com "Desfazer". */
export function useIdeaActions() {
  const navigate = useNavigate()
  const { create, update } = useIdeaMutations()
  const projects = useProjectMutations()
  const decisions = useDecisionActions()
  const tasks = useTaskMutations()

  function change(idea: Idea, patch: IdeaPatch, message: string, detail = idea.title) {
    const before = Object.fromEntries(
      Object.keys(patch).map((key) => [key, idea[key as keyof Idea]]),
    ) as IdeaPatch
    update.mutate({ id: idea.id, patch })
    toast({
      message,
      detail,
      action: { label: 'Desfazer', onClick: () => update.mutate({ id: idea.id, patch: before }) },
    })
  }
  const looked = () => new Date().toISOString()

  /** O projeto nasce com o que já foi respondido. O nome é mais curto: o que não couber vai na descrição. */
  function startProject(idea: Idea) {
    const { title, notes, workspace_id } = idea
    const forWhom = answerOf(idea, 'for_whom')
    const text = [
      title.length > PROJECT_NAME ? title : '',
      forWhom && `Para quem é: ${forWhom}`,
      notes.trim(),
    ]
    return projects.start(
      title.slice(0, PROJECT_NAME),
      workspace_id,
      text.filter(Boolean).join('\n\n').slice(0, PROJECT_TEXT),
    )
  }

  /** Vira projeto ou tarefa: as respostas vão junto, e a ideia guarda o vínculo. */
  function become(idea: Idea, kind: 'project' | 'task') {
    const { workspace_id, title, notes } = idea
    const id = kind === 'project' ? startProject(idea) : crypto.randomUUID()
    const firstStep = kind === 'project' ? answerOf(idea, 'first_step') : ''
    const taskId = kind === 'task' ? id : firstStep ? crypto.randomUUID() : null
    if (kind === 'task')
      tasks.create.mutate({
        id,
        workspace_id,
        title,
        notes: [notes.trim(), answersAsText(idea)].filter(Boolean).join('\n\n'),
        position: atEnd(),
      })
    // Depois de o projeto entrar na fila: nada que aponte para ele pode chegar ao servidor antes.
    setTimeout(() => {
      const doubt = answerOf(idea, 'to_find_out')
      if (kind === 'project' && doubt) decisions.ask(id, doubt, null)
      if (firstStep && taskId)
        tasks.create.mutate({
          id: taskId,
          workspace_id,
          project_id: id,
          title: firstStep,
          position: atEnd(),
        })
      update.mutate({
        id: idea.id,
        patch: {
          project_id: kind === 'project' ? id : null,
          task_id: kind === 'task' ? id : null,
          became_at: looked(),
        },
      })
    })
    toast({
      tone: 'success',
      message: kind === 'project' ? 'Virou projeto' : 'Virou tarefa',
      detail: title,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            back(idea, idea.looked_at)
            const trash = { deleted_at: looked() }
            // A dúvida vai para a lixeira dentro do projeto; a tarefa, por conta própria.
            if (kind === 'project') projects.update.mutate({ id, patch: trash })
            if (taskId) tasks.update.mutate({ id: taskId, patch: trash })
          },
        },
        {
          label: 'Abrir',
          onClick: () => void navigate(kind === 'project' ? `/projetos/${id}` : `/tarefas?tarefa=${id}`),
        },
      ],
    })
  }

  /** Volta para o varal, do jeito que estava. */
  const back = (idea: Idea, lookedAt = looked()) =>
    update.mutate({
      id: idea.id,
      patch: { project_id: null, task_id: null, became_at: null, looked_at: lookedAt },
    })

  return {
    add: (title: string, workspaceId: string) => {
      const id = crypto.randomUUID()
      create.mutate({ id, workspace_id: workspaceId, title })
      return id
    },
    edit: (idea: Idea, patch: IdeaPatch) => update.mutate({ id: idea.id, patch }),
    /** Texto vazio apaga a resposta. Responder conta como mexer na ideia. */
    answer(idea: Idea, question: IdeaAnswer, text: string) {
      const last = answersIn(idea) === 2 && !answerOf(idea, question) && text
      change(
        idea,
        { [question]: text, looked_at: looked() },
        last ? 'Revelada. Já dá para começar' : text ? 'Guardado' : 'Resposta apagada',
      )
    },
    later: (idea: Idea) => change(idea, { looked_at: looked() }, `Volta a perguntar em ${QUIET_DAYS} dias`),
    discard: (idea: Idea) => change(idea, { deleted_at: looked() }, 'Na lixeira por 30 dias'),
    become,
    back: (idea: Idea) => back(idea),
  }
}
export type IdeaActions = ReturnType<typeof useIdeaActions>

export type Outcome = {
  idea: Idea
  kind: 'project' | 'task'
  to: string
  name: string
  /** "Projeto, 9 de 16 tarefas", "Tarefa, ✓ feita". Nulo quando foi apagado. */
  state: string | null
  /** De 0 a 100, quando há o que medir. */
  percent: number | null
}

/** No que cada ideia virou, com o andamento lido de lá. */
export function useOutcomes(became: Idea[]): Outcome[] {
  const projects = useProjects()
  const milestones = useMilestones()
  const tasks = useTasks()
  const findTask = useTaskFinder(became.flatMap((i) => i.task_id ?? []))
  return became.flatMap((idea): Outcome[] => {
    if (idea.task_id) {
      const task = findTask(idea.task_id)
      if (task === undefined) return []
      return [
        {
          idea,
          kind: 'task',
          to: `/tarefas?tarefa=${idea.task_id}`,
          name: task?.title ?? idea.title,
          state: task ? (task.completed_at ? 'Tarefa, ✓ feita' : 'Tarefa em aberto') : null,
          percent: task?.completed_at ? 100 : null,
        },
      ]
    }
    if (!projects.data || !tasks.data) return []
    const project = projects.data.find((p) => p.id === idea.project_id)
    const progress = projectProgress(idea.project_id ?? '', milestones.data ?? [], tasks.data)
    const { done, total } = progress.basis === 'milestones' ? progress.milestones : progress.tasks
    const unit = progress.basis === 'milestones' ? ['marco', 'marcos'] : ['tarefa', 'tarefas']
    const what = project?.status === 'paused' ? 'Projeto pausado' : 'Projeto'
    const finished = project?.status === 'done'
    return [
      {
        idea,
        kind: 'project',
        to: `/projetos/${idea.project_id}`,
        name: project?.name ?? idea.title,
        state: !project
          ? null
          : project.archived_at
            ? 'Projeto arquivado'
            : finished
              ? 'Projeto, ✓ concluído'
              : total
                ? `${what}, ${done} de ${count(total, unit[0] as string, unit[1] as string)}`
                : `${what}, sem tarefas ainda`,
        percent: !project ? null : finished ? 100 : total ? progress.percent : null,
      },
    ]
  })
}
