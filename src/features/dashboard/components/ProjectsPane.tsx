import { Link, useNavigate } from 'react-router'

import { Button, EmptyState, IconPlus, IconProjects, Steps } from '@/components/ui'
import { cn } from '@/lib/cn'

import { milestoneWhen } from '../labels'
import { type DashboardData, type ProjectView } from '../useDashboardData'
import { Block, BlockError, Dot, RowsSkeleton } from './parts'

const SHOWN = 5
const STATUS: Record<string, string> = { planning: 'Planejando', paused: 'Pausado' }

/** Os projetos abertos: quanto já foi, em marcos ou tarefas, e o que vem a seguir. */
export function ProjectsPane({ data }: { data: DashboardData }) {
  const navigate = useNavigate()
  const { projects: query, milestones } = data.queries
  const { projects } = data
  const list = projects.slice(0, SHOWN)
  const pending = query.isPending || milestones.isPending
  return (
    <Block
      title="Projetos"
      note={list.some(({ marks }) => marks.length > 1) ? 'cada traço é um marco' : undefined}
      link={projects.length ? { to: '/projetos', label: 'Ver todos' } : undefined}
    >
      {(query.isError && !query.data) || (milestones.isError && !milestones.data) ? (
        <BlockError
          what="os projetos"
          onRetry={() => {
            void query.refetch()
            void milestones.refetch()
          }}
        />
      ) : pending ? (
        <RowsSkeleton label="Carregando projetos" />
      ) : list.length === 0 ? (
        <EmptyState
          tone="accent"
          icon={<IconProjects size={22} />}
          title="Nenhum projeto ativo"
          description="Projetos juntam tarefas e marcos e mostram o progresso de verdade."
          actions={
            <Button variant="glass" onClick={() => void navigate('/projetos?novo=1')}>
              <IconPlus size={16} />
              Novo projeto
            </Button>
          }
        />
      ) : (
        <ul className="m-0 flex flex-1 list-none flex-col p-0">
          {list.map((view) => (
            <ProjectLine key={view.project.id} view={view} data={data} />
          ))}
        </ul>
      )}
      {projects.length > SHOWN ? (
        <p className="m-0 text-[13px] text-fg-3">Mais {projects.length - SHOWN} em Projetos</p>
      ) : null}
    </Block>
  )
}

function ProjectLine({
  view: { project, progress, marks },
  data,
}: {
  view: ProjectView
  data: DashboardData
}) {
  const ws = data.wsById.get(project.workspace_id)
  const { basis, milestones, tasks, next } = progress
  const done =
    basis === 'milestones'
      ? `${milestones.done} de ${milestones.total} marcos`
      : basis === 'tasks'
        ? `${tasks.done} de ${tasks.total} tarefas`
        : 'Sem tarefas'
  const when = next?.due_on ? milestoneWhen(next.due_on, data.today) : null
  return (
    <li className="grid flex-[1_0_auto] items-center border-t border-divider first:border-t-0">
      <Link
        to={`/projetos/${project.id}`}
        className="grid min-h-[68px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-item py-3 text-[14.5px] text-fg-1 no-underline hover:bg-hover focus-visible:shadow-focus @min-[480px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.95fr)] @min-[480px]:gap-x-[22px]"
      >
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold break-words">{project.name}</span>
          <span className="flex gap-[7px] text-[13px] leading-snug text-fg-3">
            <Dot className={cn('mt-[6px]', ws?.dotClass ?? 'bg-fg-3')} />
            {[ws?.name, done, STATUS[project.status]].filter(Boolean).join(' · ')}
          </span>
        </span>
        <Steps
          className="order-3 col-span-2 @min-[480px]:order-none @min-[480px]:col-span-1"
          steps={
            basis === 'milestones'
              ? marks.map((mark) => ({ value: mark ? 1 : 0 }))
              : [{ value: progress.percent / 100 }]
          }
        />
        <span className="flex max-w-[150px] min-w-0 flex-col text-right text-[13px] leading-snug text-fg-2 @min-[480px]:max-w-none @min-[480px]:text-left">
          <span className="truncate">
            <span className="sr-only">Próximo marco: </span>
            {next ? next.name : basis === 'milestones' ? 'Marcos feitos' : 'Sem marcos'}
          </span>
          {when ? (
            <span className={cn(when.soon ? 'font-semibold text-warning-fg' : 'text-fg-3')}>{when.text}</span>
          ) : null}
        </span>
      </Link>
    </li>
  )
}
