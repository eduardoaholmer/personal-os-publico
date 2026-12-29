import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Button, clearToasts, ErrorState, IconChevronRight, IconPlus, Pane } from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import { TaskDetailsDialog, useTaskMutations, useTasks } from '@/features/tasks'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { localDateKey } from '@/lib/dates'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'

import { useRepos } from '../github'
import {
  useMilestoneMutations,
  useMilestones,
  useProjectMutations,
  useProjectOptions,
  useProjects,
} from '../hooks'
import { type Clock, isClosed, sortViews, viewProject } from '../overview'
import { type Project, PROJECT_STATUS_LABELS, type ProjectStatus } from '../types'
import { count } from '../words'
import { MilestoneCard } from './MilestoneCard'
import { FirstProject, NewProjectCard, type SpaceOption } from './NewProject'
import { Dot, WIDE } from './parts'
import { ProjectCards, Timeline } from './Timeline'

/** Tela Projetos: todos na mesma linha do tempo, o próximo passo de cada um e os encerrados no fim. */
export function ProjectsPage() {
  const projects = useProjects()
  const milestones = useMilestones()
  const tasks = useTasks()
  const repos = useRepos()
  const workspaces = useActiveWorkspaces()
  const { workspace: filtered, matches } = useWorkspaceFilter()
  const projectOptions = useProjectOptions()
  const mutations = useProjectMutations()
  const { moveTo } = useMilestoneMutations()
  const { complete } = useTaskMutations()
  const timeZone = useTimeZone()
  const now = useNow()
  const wide = useMediaQuery(WIDE)
  const navigate = useNavigate()
  const refocus = useFocusKeeper()
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<{ project: string; milestone: string } | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)

  const clock: Clock = useMemo(() => ({ now, today: localDateKey(now, timeZone), timeZone }), [now, timeZone])
  const spaces = useMemo(
    () =>
      new Map<string, SpaceOption>(
        workspaces.active.map((w) => [w.id, { id: w.id, name: w.name, dotClass: colorOf(w.color).dot }]),
      ),
    [workspaces.active],
  )
  const visible = (projects.data ?? []).filter((p) => spaces.has(p.workspace_id) && matches(p.workspace_id))
  const closed = visible.filter(isClosed)
  const views = sortViews(
    visible
      .filter((p) => !isClosed(p))
      .map((p) =>
        viewProject(
          p,
          milestones.data ?? [],
          tasks.data ?? [],
          clock,
          repos.data?.find((r) => r.project_id === p.id),
        ),
      ),
  )

  const queries = [projects, milestones, tasks]
  const failed = queries.some((q) => q.isError && !q.data) || workspaces.isError
  const loading = !failed && (queries.some((q) => q.isPending && !q.data) || workspaces.isPending)
  const ready = !loading && !failed
  const creating = params.get('novo') === '1'
  const canCreate = ready && spaces.size > 0

  function setParam(key: 'novo' | 'tarefa', value: string | null) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: value === null })
  }

  const create = (name: string, workspaceId: string) =>
    void navigate(`/projetos/${mutations.start(name, workspaceId)}`)

  const newProject = {
    spaces: [...spaces.values()],
    space: filtered?.id ?? workspaces.active[0]?.id ?? '',
    onCreate: create,
  }
  const pickedView = views.find((v) => v.project.id === picked?.project)
  const pickedMilestone = pickedView?.milestones.find((m) => m.id === picked?.milestone)

  const List = wide ? Timeline : ProjectCards
  return (
    <>
      <header className="flex min-h-[46px] items-center gap-3 px-1 pt-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 font-display text-[28px] leading-[1.1] tracking-[-0.03em] md:text-[36px]">
          <h1 className="m-0 font-semibold">Projetos</h1>
          {ready && views.length ? (
            <p className="m-0 font-medium whitespace-nowrap text-fg-3">
              {count(views.length, 'aberto', 'abertos')}
            </p>
          ) : null}
        </div>
        {canCreate && views.length ? (
          <Button
            ref={addButton}
            variant="glass"
            className="ml-auto"
            onClick={() => {
              clearToasts()
              setParam('novo', '1')
            }}
          >
            <IconPlus size={16} />
            Projeto
          </Button>
        ) : null}
      </header>
      <WorkspaceFilter className="lg:hidden" />

      {failed ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar seus projetos"
            description="Confira a conexão e tente de novo."
            onRetry={() => {
              for (const query of queries) void query.refetch()
              void workspaces.refetch()
            }}
          />
        </Pane>
      ) : ready && views.length === 0 ? (
        <FirstProject key={filtered?.id} {...newProject} filteredName={filtered?.name} focus={creating} />
      ) : (
        <div
          aria-label={loading ? 'Carregando projetos' : undefined}
          aria-busy={loading || undefined}
          role={loading ? 'group' : undefined}
          className="flex flex-col gap-3.5 md:gap-5"
        >
          <List
            views={views}
            spaces={spaces}
            clock={clock}
            loading={loading}
            onOpenTask={(task) => {
              clearToasts()
              setParam('tarefa', task.id)
            }}
            onDone={(task) => {
              // A próxima do mesmo projeto toma o lugar dela.
              refocus(`[data-project="${task.project_id}"] input`)
              complete(task, timeZone)
            }}
            onOpenMilestone={(view, milestone, from) => {
              clearToasts()
              anchor.current = from
              setPicked({ project: view.project.id, milestone: milestone.id })
            }}
            onMoveMilestone={moveTo}
          />
        </div>
      )}

      {ready && closed.length ? (
        <Closed projects={closed} spaces={spaces} onReopen={mutations.reopen} />
      ) : null}

      <MilestoneCard
        target={
          pickedView && pickedMilestone
            ? {
                view: pickedView,
                milestone: pickedMilestone,
                dotClass: spaces.get(pickedView.project.workspace_id)?.dotClass,
              }
            : null
        }
        anchor={anchor}
        clock={clock}
        linked
        onClose={() => setPicked(null)}
      />
      <NewProjectCard
        open={creating && canCreate && views.length > 0}
        anchor={addButton}
        onClose={() => setParam('novo', null)}
        {...newProject}
      />
      <TaskDetailsDialog
        taskId={params.get('tarefa')}
        onClose={() => setParam('tarefa', null)}
        projects={projectOptions}
      />
    </>
  )
}

/** O que foi concluído ou arquivado. Fica recolhido, e volta com um toque. */
function Closed({
  projects,
  spaces,
  onReopen,
}: {
  projects: Project[]
  spaces: Map<string, SpaceOption>
  onReopen: (project: Project) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label="Projetos encerrados" className="flex flex-col gap-1 px-1 md:px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-item border-0 bg-transparent pr-2.5 text-[14px] font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus"
      >
        <IconChevronRight size={16} className={cn('transition-transform', open && 'rotate-90')} />
        Encerrados <span className="font-normal text-fg-3 tabular">{projects.length}</span>
      </button>
      {open ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex min-h-12 items-center gap-3 border-t border-divider text-[14.5px] md:px-2"
            >
              <Dot className={spaces.get(project.workspace_id)?.dotClass ?? 'bg-fg-3'} />
              <Link
                to={`/projetos/${project.id}`}
                className="flex min-h-11 min-w-0 items-center rounded-item text-fg-1 no-underline hover:underline focus-visible:shadow-focus"
              >
                <span className="truncate">{project.name}</span>
              </Link>
              <span className="ml-auto text-[13px] text-fg-3">
                {project.archived_at ? 'Arquivado' : PROJECT_STATUS_LABELS[project.status as ProjectStatus]}
              </span>
              <Button variant="text" size="sm" onClick={() => onReopen(project)}>
                Reabrir <span className="sr-only">{project.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
