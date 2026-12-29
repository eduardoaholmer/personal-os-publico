import { useIsMutating } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import {
  Button,
  clearToasts,
  EmptyState,
  ErrorState,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconPencil,
  IconProjects,
  Pane,
  Skeleton,
} from '@/components/ui'
import { useNotes } from '@/features/notes'
import { useTimeZone } from '@/features/profile'
import { type Task, TaskDetailsDialog, useTasks } from '@/features/tasks'
import { colorOf, useActiveWorkspaces } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { localDateKey } from '@/lib/dates'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'

import { codeBadge, pullNote } from '../code'
import { type Marked, tasksIn } from '../columns'
import { isOpen } from '../decisions'
import { countDocs } from '../docs'
import { useRepo } from '../github'
import {
  useMilestoneMutations,
  useMilestones,
  useProjectMutations,
  useProjectOptions,
  useProjects,
} from '../hooks'
import { type Clock, type ProjectView, viewProject } from '../overview'
import { type Project, PROJECT_STATUS_LABELS, type ProjectStatus } from '../types'
import { useBoardMoves } from '../useBoardMoves'
import { useDecisions } from '../useDecisions'
import { useFiles } from '../useFiles'
import { VIEW_NAMES, type ViewName } from '../views'
import { Board } from './Board'
import { Code, RepoStamp } from './Code'
import { Decisions } from './Decisions'
import { Documents } from './Documents'
import { EditProject } from './EditProject'
import { MilestoneCard } from './MilestoneCard'
import { Dot, WIDE } from './parts'
import { PocketBoard } from './PocketBoard'
import { ProjectHero } from './ProjectHero'
import { Roadmap } from './Roadmap'
import { type TicketInfo } from './Ticket'
import { RoadLegend, ViewTabs } from './ViewTabs'

/** Um projeto por dentro: quanto falta, os marcos e, embaixo, uma das formas de ver o resto. */
export function ProjectPage() {
  const { projectId = '' } = useParams()
  const projects = useProjects()
  const milestones = useMilestones()
  const tasks = useTasks()
  const { repo } = useRepo(projectId)
  const creating = useIsMutating({ mutationKey: ['projects', 'create'] }) > 0
  const timeZone = useTimeZone()
  const now = useNow()
  const clock: Clock = useMemo(() => ({ now, today: localDateKey(now, timeZone), timeZone }), [now, timeZone])

  const queries = [projects, milestones, tasks]
  if (queries.some((q) => q.isError && !q.data))
    return (
      <Pane>
        <NoTitle />
        <ErrorState
          title="Não deu para carregar o projeto"
          description="Confira a conexão e tente de novo."
          onRetry={() => {
            for (const query of queries) void query.refetch()
          }}
        />
      </Pane>
    )
  if (!projects.data || !milestones.data || !tasks.data) return <Loading />

  const project = projects.data.find((p) => p.id === projectId)
  // Acabou de ser criado: a lista se atualiza logo depois de a página abrir.
  if (!project && creating) return <Loading />
  if (!project)
    return (
      <Pane>
        <NoTitle />
        <EmptyState
          tone="neutral"
          icon={<IconProjects size={22} />}
          title="Projeto não encontrado"
          description="Ele pode ter ido para a lixeira, ou o link está incompleto."
          actions={
            <Link
              to="/projetos"
              className="flex min-h-11 items-center rounded-item px-2 text-[14px] font-medium text-link focus-visible:shadow-focus"
            >
              Ver projetos
            </Link>
          }
        />
      </Pane>
    )
  return (
    <Opened
      key={project.id}
      view={viewProject(project, milestones.data, tasks.data, clock, repo)}
      allTasks={tasks.data}
      clock={clock}
    />
  )
}

function Opened({ view, allTasks, clock }: { view: ProjectView; allTasks: Task[]; clock: Clock }) {
  const { project, milestones } = view
  const workspaces = useActiveWorkspaces()
  const projectOptions = useProjectOptions()
  const { update, setStatus, archive, reopen } = useProjectMutations()
  const { finish, moveTo } = useMilestoneMutations()
  const decisions = useDecisions()
  const notes = useNotes()
  const files = useFiles()
  const { repo } = useRepo(project.id)
  const moves = useBoardMoves(view, clock.timeZone)
  const wide = useMediaQuery(WIDE)
  const refocus = useFocusKeeper()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(false)
  /** O cartão do marco: um que existe, ou um novo. */
  const [card, setCard] = useState<string | 'new' | null>(null)
  const anchor = useRef<HTMLElement | null>(null)

  const setParam = (key: Param, value: string | null) =>
    setParams((all) => withParam(all, key, value), { replace: true })
  const asView = params.get('ver')
  const shownView: ViewName = asView && asView in VIEW_NAMES ? (asView as ViewName) : 'quadro'
  const ownDecisions = decisions.data?.filter((d) => d.project_id === project.id) ?? null

  const ids = new Set(milestones.map((m) => m.id))
  const asked = params.get('marco')
  const marked: Marked = asked === 'sem' ? 'none' : asked && ids.has(asked) ? asked : 'all'
  const milestone = milestones.find((m) => m.id === marked)
  const shown = tasksIn(view.tasks, marked, ids)
  const open = shown.filter((t) => !t.completed_at).length
  const ready = milestone && !milestone.completed_at && shown.length > 0 && open === 0

  const names = new Map(milestones.map((m) => [m.id, m.name]))
  const parts = new Map<string, Task[]>()
  for (const part of allTasks)
    if (part.parent_id && !part.deleted_at)
      parts.set(part.parent_id, [...(parts.get(part.parent_id) ?? []), part])

  const ticket = (task: Task): TicketInfo => ({
    task,
    parts: (parts.get(task.id) ?? []).sort(
      (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at),
    ),
    milestone: marked === 'all' && task.milestone_id ? names.get(task.milestone_id) : undefined,
    clock,
    pull: repo && task.pull_number ? pullNote(repo, task.pull_number) : undefined,
    onOpen: ({ id }) => {
      clearToasts()
      setParam('tarefa', id)
    },
    onToggle: (changed, done) => {
      // Trocar de coluna troca o cartão de lugar; quem usa teclado continua nele.
      refocus(`[data-task="${changed.id}"] input, [data-lane][aria-pressed="true"]`)
      if (done) moves.done(changed)
      else moves.reopen(changed)
    },
    onTick: moves.tick,
  })

  const openCard = (id: string | 'new', from: HTMLElement) => {
    clearToasts()
    anchor.current = from
    setCard(id)
  }
  const cardMilestone = milestones.find((m) => m.id === card)
  const space = workspaces.active.find((w) => w.id === project.workspace_id)
  const dotClass = space ? colorOf(space.color).dot : 'bg-fg-3'
  const BoardView = wide ? Board : PocketBoard

  return (
    <>
      {project.archived_at ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-card bg-warning/10 px-4 py-2 text-[14px] inset-ring inset-ring-warning/32"
        >
          <span className="flex-1">Projeto arquivado. Ele não aparece na lista, e nada foi apagado.</span>
          <Button size="sm" variant="glass" onClick={() => reopen(project)}>
            Reabrir
          </Button>
        </div>
      ) : null}

      <Header
        project={project}
        space={space?.name}
        dotClass={dotClass}
        onStatus={(status) => setStatus(project, status)}
        onEdit={() => {
          clearToasts()
          setEditing(true)
        }}
      />

      <ProjectHero
        view={view}
        clock={clock}
        marked={marked}
        onMark={(next) =>
          setParams(
            (all) => {
              const marco = next === 'all' ? null : next === 'none' ? 'sem' : next
              // Documentos e código não são de um marco: escolher um leva ao quadro dele.
              const loose = shownView === 'documentos' || shownView === 'codigo'
              return withParam(loose ? withParam(all, 'ver', null) : all, 'marco', marco)
            },
            { replace: true },
          )
        }
        wide={wide}
        onAdd={(from) => openCard('new', from)}
      />

      <Pane aria-label={VIEW_NAMES[shownView]} className="gap-0! overflow-clip p-0!">
        <h2 className="sr-only">{VIEW_NAMES[shownView]}</h2>
        <div className="flex min-h-[66px] flex-wrap items-center gap-2 px-3 pt-2.5 pb-2 md:gap-3 min-[73.75rem]:py-2.5 min-[73.75rem]:pr-[18px]">
          <ViewTabs
            shown={shownView}
            onShow={(next) => setParam('ver', next === 'quadro' ? null : next)}
            counts={{
              quadro: view.open.length,
              documentos: notes.data && files.data ? countDocs(notes.data, files.data, project) : undefined,
              decisoes: ownDecisions?.filter(isOpen).length,
            }}
            code={repo || shownView === 'codigo' ? codeBadge(repo) : undefined}
          />
          {milestone && (shownView === 'quadro' || shownView === 'roadmap') ? (
            <span className="ml-auto flex items-center gap-2 max-[73.74rem]:w-full max-[73.74rem]:px-1">
              <b className="mr-auto min-w-0 truncate font-display text-[14.5px] font-semibold min-[73.75rem]:hidden">
                {milestone.name}
              </b>
              <Button
                size="sm"
                variant="glass"
                onClick={(event) => openCard(milestone.id, event.currentTarget)}
              >
                <span>
                  Editar<span className={cn(!wide && 'sr-only')}> marco</span>
                </span>
              </Button>
              {milestone.completed_at ? null : (
                <Button
                  size="sm"
                  variant={ready ? 'primary' : 'glass'}
                  onClick={() => {
                    setParam('marco', null)
                    finish(milestone, open)
                  }}
                >
                  <IconCheck size={15} />
                  Concluir marco
                </Button>
              )}
            </span>
          ) : wide && shownView === 'roadmap' && milestones.length ? (
            <RoadLegend />
          ) : shownView === 'codigo' && repo ? (
            <RepoStamp repo={repo} clock={clock} />
          ) : null}
        </div>
        {shownView === 'quadro' ? (
          <BoardView
            tasks={shown}
            doing={view.tasks.filter((t) => t.status === 'doing').length}
            limit={project.wip_limit}
            moves={moves}
            target={milestone && !milestone.completed_at ? { id: milestone.id, name: milestone.name } : null}
            ticket={ticket}
          />
        ) : shownView === 'roadmap' ? (
          <div className="border-t border-divider">
            <Roadmap
              view={view}
              decisions={ownDecisions ?? []}
              clock={clock}
              chosen={marked === 'all' ? null : marked}
              wide={wide}
              onOpen={(target, from) => openCard(target.id, from)}
              onAdd={(from) => openCard('new', from)}
              onMove={moveTo}
              onFinish={finish}
              onDecisions={() => setParam('ver', 'decisoes')}
            />
          </div>
        ) : shownView === 'decisoes' ? (
          <div className="border-t border-divider">
            <Decisions
              projectId={project.id}
              decisions={ownDecisions}
              failed={decisions.isError}
              onRetry={() => void decisions.refetch()}
              milestones={milestones}
              marked={marked}
              clock={clock}
            />
          </div>
        ) : shownView === 'codigo' ? (
          <Code project={project} tasks={view.tasks} clock={clock} />
        ) : (
          <Documents
            project={project}
            tint={space ? colorOf(space.color).css : undefined}
            notes={notes}
            files={files}
            clock={clock}
            wide={wide}
          />
        )}
      </Pane>

      <TaskDetailsDialog
        taskId={params.get('tarefa')}
        onClose={() => setParam('tarefa', null)}
        projects={projectOptions}
      />
      <MilestoneCard
        target={
          card === 'new'
            ? { view, dotClass }
            : cardMilestone
              ? { view, milestone: cardMilestone, dotClass }
              : null
        }
        anchor={anchor}
        clock={clock}
        onClose={() => setCard(null)}
      />
      {editing ? (
        <EditProject
          project={project}
          workspaces={workspaces.active}
          onClose={() => setEditing(false)}
          onArchive={() => {
            setEditing(false)
            archive(project)
          }}
          onLinkRepo={() => {
            setEditing(false)
            setParam('ver', 'codigo')
          }}
          onSave={(patch) => {
            setEditing(false)
            update.mutate({ id: project.id, patch })
          }}
        />
      ) : null}
    </>
  )
}

type Param = 'marco' | 'tarefa' | 'ver'
function withParam(params: URLSearchParams, key: Param, value: string | null): URLSearchParams {
  const next = new URLSearchParams(params)
  if (value) next.set(key, value)
  else next.delete(key)
  return next
}

const STATUS_DOT: Record<ProjectStatus, string> = {
  planning: 'bg-fg-3',
  active: 'bg-success',
  paused: 'bg-warning',
  done: 'bg-agenda-bar',
}

function Header({
  project,
  space,
  dotClass,
  onStatus,
  onEdit,
}: {
  project: Project
  space?: string
  dotClass: string
  onStatus: (status: ProjectStatus) => void
  onEdit: () => void
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-1 pt-1.5 md:gap-x-3.5 md:gap-y-2">
      <div className="-mt-2 -mb-2.5 w-full">
        <Link
          to="/projetos"
          className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-item pr-2.5 pl-0.5 text-[14px] font-medium text-fg-2 no-underline hover:text-fg-1 focus-visible:shadow-focus"
        >
          <IconChevronLeft size={16} />
          Projetos
        </Link>
      </div>
      <h1 className="m-0 min-w-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] wrap-anywhere max-md:w-full md:text-[36px]">
        {project.name}
      </h1>
      <div className="relative mr-auto flex items-center">
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-[15px] size-[7px] rounded-full',
            STATUS_DOT[project.status as ProjectStatus],
          )}
        />
        <select
          aria-label="Situação do projeto"
          value={project.status}
          onChange={(event) => onStatus(event.target.value as ProjectStatus)}
          className="min-h-11 cursor-pointer appearance-none rounded-full border border-line bg-fill pr-[34px] pl-[31px] text-[13.5px] font-medium text-fg-1 focus-visible:shadow-focus [&>option]:bg-surface-solid"
        >
          {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((status) => (
            <option key={status} value={status}>
              {PROJECT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <IconChevronDown size={14} className="pointer-events-none absolute right-3 text-fg-3" />
      </div>
      <Button variant="glass" onClick={onEdit}>
        <IconPencil size={16} />
        Editar
      </Button>
      <p className="m-0 -mt-1 flex w-full flex-wrap items-center gap-x-2 text-[14.5px] text-fg-2 max-md:hidden">
        <Dot className={dotClass} />
        <span>{[space, project.description, project.stack.join(', ')].filter(Boolean).join(' · ')}</span>
      </p>
    </header>
  )
}

/** Sem o nome do projeto à mão, a página ainda precisa de um título para quem usa leitor de tela. */
const NoTitle = () => <h1 className="sr-only">Projeto</h1>

/** O cabeçalho, os marcos e as quatro colunas no lugar em que vão ficar. */
const Loading = () => (
  <div
    aria-label="Carregando projeto"
    aria-busy="true"
    role="group"
    className="flex flex-col gap-3.5 md:gap-5"
  >
    <div className="flex flex-col gap-3 px-1 pt-2">
      <NoTitle />
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-9 w-2/3 max-w-[340px]" />
    </div>
    <Pane as="div" className="min-h-[124px] flex-row! items-center">
      <Skeleton className="h-14 w-24" />
      <span className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-52" />
      </span>
    </Pane>
    <Pane as="div" className="min-h-[430px] md:flex-row!">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cn('flex flex-1 flex-col gap-2.5', i > 1 && 'max-md:hidden')}>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-14 w-full rounded-card" />
        </span>
      ))}
    </Pane>
  </div>
)
