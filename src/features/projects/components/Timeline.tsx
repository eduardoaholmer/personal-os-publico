import { useRef } from 'react'
import { Link } from 'react-router'

import { Pane, Skeleton, useGlide } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { shortDate } from '@/lib/dates'

import { type Clock, nearestMilestone, type ProjectView } from '../overview'
import { AHEAD, mondaysOf, placeOf } from '../track'
import { type Milestone, PROJECT_STATUS_LABELS, type ProjectStatus } from '../types'
import { awayText, countdown, progressText, remainingText } from '../words'
import { type SpaceOption } from './NewProject'
import { NextTask } from './NextTask'
import { Diamond, Dot, Headline, RemainingText } from './parts'
import { MiniTrack, TickMark, Track } from './Track'

export type ListProps = {
  views: ProjectView[]
  spaces: Map<string, SpaceOption>
  clock: Clock
  loading?: boolean
  onOpenTask: (task: Task) => void
  onDone: (task: Task) => void
  onOpenMilestone: (view: ProjectView, milestone: Milestone, from: HTMLElement) => void
  onMoveMilestone: (milestone: Milestone, day: string) => void
}

/** As mesmas três colunas no cabeçalho, nas linhas e na régua que passa por trás delas. */
const COLUMNS =
  'grid grid-cols-[180px_minmax(0,1fr)_206px] gap-[22px] px-[22px] min-[83.25rem]:grid-cols-[204px_minmax(0,1fr)_232px] min-[83.25rem]:gap-[26px] min-[83.25rem]:px-[26px]'

/** Todos os projetos na mesma linha do tempo, com o que vem a seguir em cada um. */
export function Timeline({ views, spaces, clock, loading = false, ...on }: ListProps) {
  const list = useRef<HTMLUListElement>(null)
  useGlide(list, views.map((v) => v.project.id).join(), { item: 'project' })
  const { today } = clock
  const mondays = mondaysOf(today, AHEAD)
  const now = `${placeOf(today, today, AHEAD)}%`
  const after = nearestMilestone(views)?.soonAfter ?? 0
  return (
    <Pane aria-label="Linha do tempo dos projetos" className="gap-0! overflow-clip p-0!">
      <div className="flex items-center gap-6 px-[26px] pt-6 pb-[22px]">
        {loading ? <HeadlineSkeleton /> : <Nearest views={views} clock={clock} />}
        <div className="ml-auto flex shrink-0 flex-col items-end gap-2 text-fg-3">
          {after ? (
            <p className="m-0 hidden text-[13.5px] text-fg-2 min-[83.25rem]:block">
              {after === 1 ? 'Outro marco cai' : `Outros ${after} marcos caem`} até uma semana depois.
            </p>
          ) : null}
          <p className="m-0 flex flex-wrap justify-end gap-x-[18px] gap-y-1.5 text-[12.5px] *:flex *:items-center *:gap-2">
            <span>
              <TickMark kind="done" />
              tarefa feita
            </span>
            <span>
              <TickMark kind="open" />
              tarefa com prazo
            </span>
            <span>
              <Diamond tone="next" />
              marco
            </span>
          </p>
        </div>
      </div>
      <div aria-hidden="true" className={cn(COLUMNS, 'min-h-[34px] items-center text-[12.5px] text-fg-3')}>
        <span />
        <div className="relative h-5 *:absolute *:-translate-x-1/2 *:whitespace-nowrap">
          {mondays
            .filter((m) => m.labeled)
            .map((m) => (
              <span
                key={m.day}
                // Na tela mais estreita, a segunda da mesma semana encosta em "hoje".
                className={cn(
                  'tabular',
                  Math.abs(m.left - placeOf(today, today, AHEAD)) < 11 && 'max-[80rem]:hidden',
                )}
                style={{ left: `${m.left}%` }}
              >
                {shortDate(m.day)}
              </span>
            ))}
          <b className="font-semibold text-lume" style={{ left: now }}>
            hoje
          </b>
        </div>
        <span>a próxima tarefa</span>
      </div>
      <div className="relative">
        <div aria-hidden="true" className={cn(COLUMNS, 'pointer-events-none absolute inset-0')}>
          <span />
          <div className="relative">
            {mondays.map((m) => (
              <i key={m.day} className="absolute inset-y-0 w-px bg-divider" style={{ left: `${m.left}%` }} />
            ))}
            <i
              className="absolute inset-y-0 -ml-px w-0.5 bg-lume opacity-75 shadow-lume"
              style={{ left: now }}
            />
          </div>
        </div>
        {loading ? (
          <RowsSkeleton />
        ) : (
          <ul ref={list} aria-label="Projetos abertos" className="relative m-0 list-none p-0">
            {views.map((view, i) => (
              <Row key={view.project.id} view={view} spaces={spaces} clock={clock} first={i === 0} {...on} />
            ))}
          </ul>
        )}
      </div>
    </Pane>
  )
}

/** Quanto falta para o marco mais perto; sem data nenhuma, quantos projetos estão abertos. */
function Nearest({ views, clock }: { views: ProjectView[]; clock: Clock }) {
  const nearest = nearestMilestone(views)
  if (!nearest) {
    const n = views.length
    return (
      <Headline said={{ led: `${n}`, tone: 'cool', words: n === 1 ? 'projeto aberto' : 'projetos abertos' }}>
        Nenhum marco com data. Crie um para ver quanto falta.
      </Headline>
    )
  }
  const { view, milestone, day } = nearest
  return (
    <Headline said={countdown(milestone.name, day, clock.today)}>
      {view.project.name}.{' '}
      <RemainingText
        left={remainingText(
          view.tasks.filter((t) => t.milestone_id === milestone.id),
          clock,
        )}
      />
    </Headline>
  )
}

/** Embaixo do nome: o progresso, a situação de quem não está andando ou o que pede atenção. */
function Note({ view }: { view: ProjectView }) {
  const status = view.project.status as ProjectStatus
  const failed = view.codeFailed ? <span className="font-medium text-danger-soft">! Não publicou</span> : null
  if (status !== 'active')
    return (
      <span className="text-fg-2">
        {status === 'paused' ? <span aria-hidden="true">Ⅱ </span> : null}
        {PROJECT_STATUS_LABELS[status]}
        {failed ? <> · {failed}</> : null}
      </span>
    )
  if (failed) return failed
  if (view.quietDays)
    return <span className="font-medium text-warning-fg">! Sem novidade há {view.quietDays} dias</span>
  return <span className="text-fg-2 tabular">{progressText(view)}</span>
}

/** O nome cobre a linha inteira com o clique; os botões ficam por cima. */
const NameLink = ({ view, className }: { view: ProjectView; className: string }) => (
  <Link
    to={`/projetos/${view.project.id}`}
    data-name-of={view.project.id}
    className={cn(
      "font-display leading-tight font-semibold tracking-[-0.015em] wrap-anywhere no-underline after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:shadow-none focus-visible:after:inset-ring-2 focus-visible:after:inset-ring-accent",
      view.project.status === 'paused' ? 'text-fg-2' : 'text-fg-1',
      className,
    )}
  >
    {view.project.name}
  </Link>
)

type RowProps = Omit<ListProps, 'views' | 'loading'> & { view: ProjectView; first: boolean }

function Row({ view, spaces, clock, first, onOpenTask, onDone, onOpenMilestone, onMoveMilestone }: RowProps) {
  const space = spaces.get(view.project.workspace_id)
  return (
    <li
      data-project={view.project.id}
      className={cn(
        COLUMNS,
        'relative min-h-28 items-center border-t border-divider transition-colors duration-(--dur-hover) hover:bg-lane-now',
      )}
    >
      <div className="flex min-w-0 flex-col gap-[3px] py-3">
        <NameLink view={view} className="text-[16.5px]" />
        <span className="flex items-center gap-2 text-[13px] text-fg-3">
          <Dot className={space?.dotClass ?? 'bg-fg-3'} />
          <span className="truncate">{space?.name}</span>
        </span>
        <span className="text-[13px]">
          <Note view={view} />
        </span>
      </div>
      <Track
        view={view}
        clock={clock}
        first={first}
        onOpen={(milestone, from) => onOpenMilestone(view, milestone, from)}
        onMove={onMoveMilestone}
      />
      <div className="pointer-events-none relative z-10 min-w-0 [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
        <NextTask view={view} clock={clock} onOpen={onOpenTask} onDone={onDone} />
      </div>
    </li>
  )
}

/** No celular e no tablet: o número em cima e um cartão por projeto, com a linha em miniatura. */
export function ProjectCards({ views, spaces, clock, loading = false, ...on }: ListProps) {
  const list = useRef<HTMLUListElement>(null)
  useGlide(list, views.map((v) => v.project.id).join(), { item: 'project' })
  const grid = 'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-3.5 p-0'
  return (
    <>
      <Pane aria-label="Próximo marco">
        {loading ? <HeadlineSkeleton /> : <Nearest views={views} clock={clock} />}
      </Pane>
      {loading ? (
        <div className={grid}>
          {[0, 1, 2].map((i) => (
            <Pane key={i} as="div" className="min-h-[196px] gap-3!">
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
              <Skeleton className="mt-3 h-1.5 w-full" />
              <Skeleton className="mt-auto h-4 w-4/5" />
            </Pane>
          ))}
        </div>
      ) : (
        <ul ref={list} aria-label="Projetos abertos" className={grid}>
          {views.map((view, i) => (
            <Card key={view.project.id} view={view} spaces={spaces} clock={clock} first={i === 0} {...on} />
          ))}
        </ul>
      )}
    </>
  )
}

function Card({ view, spaces, clock, first, onOpenTask, onDone, onOpenMilestone }: RowProps) {
  const space = spaces.get(view.project.workspace_id)
  const next = view.nextMilestone
  const late = next?.due_on && next.due_on < clock.today
  return (
    <Pane as="li" data-project={view.project.id} className="gap-1! px-[18px]! pt-4! pb-2.5!">
      <NameLink view={view} className="text-[18px]" />
      <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px] text-fg-3">
        <Dot className={space?.dotClass ?? 'bg-fg-3'} />
        <span>{space?.name}</span>
        <span aria-hidden="true">·</span>
        <Note view={view} />
      </p>
      <MiniTrack view={view} clock={clock} first={first} />
      {next ? (
        <button
          type="button"
          data-pin={next.id}
          onClick={(event) => onOpenMilestone(view, next, event.currentTarget)}
          className="relative z-10 -mx-1.5 flex min-h-11 cursor-pointer items-center gap-[11px] rounded-item border-0 bg-transparent px-1.5 text-left text-[14px] text-fg-1 hover:bg-hover focus-visible:shadow-focus"
        >
          <Diamond tone={late ? 'late' : 'next'} />
          <b className="min-w-0 truncate font-semibold">{next.name}</b>{' '}
          <span
            className={cn('ml-auto shrink-0 tabular', late ? 'font-semibold text-danger-soft' : 'text-fg-2')}
          >
            {late ? '! ' : ''}
            {next.due_on ? awayText(next.due_on, clock.today) : 'sem data'}
          </span>
        </button>
      ) : null}
      <div className="pointer-events-none relative z-10 mt-1 min-w-0 border-t border-divider pt-1.5 [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
        <NextTask view={view} clock={clock} onOpen={onOpenTask} onDone={onDone} />
      </div>
    </Pane>
  )
}

const HeadlineSkeleton = () => (
  <div className="flex h-[50px] items-center gap-[22px] md:h-16">
    <Skeleton className="h-full w-20 md:w-28" />
    <span className="flex flex-col gap-2">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-3 w-52" />
    </span>
  </div>
)

/** A régua já está certa; só as linhas esperam. */
const RowsSkeleton = () => (
  <div>
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className={cn(COLUMNS, 'min-h-28 items-center border-t border-divider')}>
        <span className="flex flex-col gap-2.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-20" />
        </span>
        <Skeleton className="h-1.5 w-3/5" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    ))}
  </div>
)
