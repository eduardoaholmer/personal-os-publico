import { type ReactNode, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { clearToasts, ErrorState, Pane, Sheet, Skeleton, useGlide } from '@/components/ui'
import { useTimeZone, useWeekStart } from '@/features/profile'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'
import { localDateKey, relativeDayLabel } from '@/lib/dates'
import { type ParsedCapture } from '@/lib/parse-capture'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'

import { dueDay, groupTasks, matchesFilters } from '../grouping'
import { useSavedViewMutations, useSavedViews, useTaskMutations, useTasks } from '../hooks'
import { count } from '../labels'
import { type ProjectOption, type Task, type TaskFilters, type ViewId } from '../types'
import { useRowGestures } from '../useRowGestures'
import { AddTask, type TaskCapture } from './AddTask'
import { TaskDetails, type WorkspaceOption } from './TaskDetails'
import { type LineContext } from './TaskLine'
import { Group, NoDate, Nothing, OneDay } from './TaskList'
import { TwoWeeks } from './TwoWeeks'
import { ViewButton, ViewFilter, type ViewOption } from './ViewFilter'
import { WhenMenu } from './WhenMenu'

const ALL = { id: 'all' as ViewId, label: 'Todas', filters: {} as TaskFilters }
const BUILT_IN: { id: ViewId; label: string; filters: TaskFilters }[] = [
  ALL,
  { id: 'high', label: 'Alta', filters: { priority: ['high'] } },
  { id: 'moving', label: 'Em andamento', filters: { status: ['doing', 'review'] } },
]
const EXAMPLES = [
  'Pagar o condomínio amanhã às 10h',
  'Ligar para o dentista hoje !alta',
  'Comprar tinta sábado',
]

type Props = {
  capture: TaskCapture
  projects?: ProjectOption[]
  agenda?: (day: string) => ReactNode
}

/**
 * Tela Tarefas: duas semanas em traços, a lista dia a dia, as que ainda não têm data e o painel de
 * detalhes. O que é de outros módulos (captura, projetos, agenda) chega da camada do app.
 */
export function TasksPage({ capture, projects = [], agenda }: Props) {
  const timeZone = useTimeZone()
  const weekStart = useWeekStart()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const tasksQuery = useTasks()
  const workspacesQuery = useActiveWorkspaces()
  const { workspace: filteredWorkspace, matches } = useWorkspaceFilter()
  const savedViews = useSavedViews()
  const savedViewMutations = useSavedViewMutations()
  const mutations = useTaskMutations()
  const [params, setParams] = useSearchParams()
  const [viewId, setViewId] = useState<ViewId>('all')
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const [whenId, setWhenId] = useState<string | null>(null)
  const whenButton = useRef<HTMLElement | null>(null)
  const columns = useRef<HTMLDivElement>(null)
  const refocus = useFocusKeeper()
  const wide = useMediaQuery('(min-width: 1280px)')

  const workspaces = useMemo(
    () =>
      new Map<string, WorkspaceOption>(
        workspacesQuery.active.map((w) => [w.id, { id: w.id, name: w.name, dotClass: colorOf(w.color).dot }]),
      ),
    [workspacesQuery.active],
  )
  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])

  // Tarefas de espaços ativos e dentro do filtro global.
  const topLevel = useMemo(
    () =>
      (tasksQuery.data ?? []).filter(
        (t) => !t.deleted_at && !t.parent_id && workspaces.has(t.workspace_id) && matches(t.workspace_id),
      ),
    [tasksQuery.data, workspaces, matches],
  )
  const subtasks = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasksQuery.data ?? []) {
      if (!task.parent_id || task.deleted_at) continue
      map.set(task.parent_id, [...(map.get(task.parent_id) ?? []), task])
    }
    for (const list of map.values())
      list.sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    return map
  }, [tasksQuery.data])
  const open = topLevel.filter((t) => !t.completed_at)

  const views: ViewOption[] = [
    ...BUILT_IN.map((view) => ({ ...view, saved: false })),
    ...(savedViews.data ?? []).map((view) => ({
      id: `saved:${view.id}` as ViewId,
      label: view.name,
      filters: view.filters as TaskFilters,
      saved: true,
    })),
  ].map((view) => ({
    ...view,
    count: open.filter((t) => matchesFilters(t, view.filters, now, timeZone)).length,
  }))
  const view = views.find((v) => v.id === viewId) ?? { ...ALL, saved: false, count: open.length }
  const inView = topLevel.filter((t) => matchesFilters(t, view.filters, now, timeZone))
  const groups = groupTasks(inView, now, timeZone)
  const noDate = groups.find((g) => g.kind === 'none')

  const selectedId = params.get('tarefa')
  const selected = selectedId
    ? (tasksQuery.data ?? []).find((t) => t.id === selectedId && !t.deleted_at)
    : undefined
  // Com os detalhes abertos ao lado, as sem data voltam para o fim da lista.
  const listed = groups.filter((g) => g.kind !== 'none' || (wide && selected))
  const whenTask = whenId ? (open.find((t) => t.id === whenId) ?? null) : null

  function select(id: string | null) {
    const next = new URLSearchParams(params)
    if (id) next.set('tarefa', id)
    else next.delete('tarefa')
    setParams(next, { replace: Boolean(id && selectedId) })
  }

  function pickDay(day: string | null) {
    setPickedDay(day)
    if (selectedId) select(null)
  }

  function toggle(task: Task, done: boolean) {
    refocus(`[data-task="${task.id}"] input`)
    if (done) mutations.complete(task, timeZone)
    else mutations.reopen(task)
  }

  function moveTo(task: Task, day: string | null) {
    if (day === dueDay(task, timeZone)) return
    refocus(`[data-when="${task.id}"]`)
    mutations.reschedule([task], day, timeZone)
  }

  function openWhen(task: Task, button: HTMLElement) {
    clearToasts()
    whenButton.current = button
    setWhenId(task.id)
  }

  /** O que o filtro em uso diz vale para a tarefa nova, se ela não disse outra coisa: assim ela aparece. */
  function add(read: ParsedCapture): boolean {
    const { priority, workspace_id, due } = view.filters
    const ws = workspacesQuery.active.find((w) => w.id === workspace_id)
    const parsed: ParsedCapture = {
      ...read,
      ...(!read.priority && priority?.length === 1 && priority[0]
        ? { priority: { value: priority[0], token: '', key: 'priority' } }
        : {}),
      ...(!read.workspace && ws
        ? { workspace: { id: ws.id, name: ws.name, token: '', key: 'workspace' } }
        : {}),
    }
    const day =
      pickedDay && pickedDay >= today ? pickedDay : due === 'today' || due === 'focus' ? today : undefined
    return capture.save(parsed, day) !== undefined
  }

  const { drag, start, ghostRef } = useRowGestures({
    onDrop: moveTo,
    onComplete: (task) => toggle(task, true),
    onWhen: openWhen,
  })

  useGlide(columns, listed.map((g) => g.items.map((t) => t.id).join()).join('|'))

  const loading = (tasksQuery.isPending && !tasksQuery.data) || workspacesQuery.isPending
  const failed = (tasksQuery.isError && !tasksQuery.data) || workspacesQuery.isError
  const ready = !loading && !failed

  const line: LineContext = {
    workspaces,
    projectNames,
    subtasks,
    selectedId,
    now,
    today,
    timeZone,
    onOpen: (task) => {
      if (!wide) clearToasts()
      select(task.id === selectedId ? null : task.id)
    },
    onToggle: toggle,
    onWhen: openWhen,
    onGrab: start,
  }

  const filterProps = {
    views,
    active: view,
    onChange: setViewId,
    suggestedName: [filteredWorkspace?.name, view.id !== 'all' ? view.label : null]
      .filter(Boolean)
      .join(', '),
    onSave: (name: string) => {
      const id = crypto.randomUUID()
      savedViewMutations.create.mutate({
        id,
        name,
        filters: { ...view.filters, ...(filteredWorkspace ? { workspace_id: filteredWorkspace.id } : {}) },
        position: (savedViews.data?.length ?? 0) + 1,
      })
      setViewId(`saved:${id}`)
    },
    onDelete: (removed: ViewOption) => {
      savedViewMutations.remove.mutate(removed.id.replace(/^saved:/, ''))
      setViewId('all')
    },
  }

  const details = selected ? (
    <TaskDetails
      key={selected.id}
      task={selected}
      subtasks={subtasks.get(selected.id) ?? []}
      workspaces={[...workspaces.values()]}
      projects={projects}
      timeZone={timeZone}
      now={now}
      onClose={() => {
        refocus(`[data-open="${selected.id}"]`)
        select(null)
      }}
    />
  ) : null
  const aside = wide && details !== null
  const future = pickedDay !== null && pickedDay >= today

  return (
    <>
      <header className="flex min-h-[46px] items-center gap-3 px-1 pt-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 font-display text-[28px] leading-[1.1] tracking-[-0.03em] md:text-[36px]">
          <h1 className="m-0 font-semibold">Tarefas</h1>
          {ready && open.length ? (
            <p className="m-0 font-medium whitespace-nowrap text-fg-3">
              {count(open.length, 'aberta', 'abertas')}
            </p>
          ) : null}
        </div>
        {ready && topLevel.length ? <ViewButton {...filterProps} /> : null}
      </header>
      <WorkspaceFilter className="lg:hidden" />

      {loading ? (
        <Loading />
      ) : failed ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar suas tarefas"
            description="Confira a conexão e tente de novo."
            onRetry={() => {
              void tasksQuery.refetch()
              void workspacesQuery.refetch()
            }}
          />
        </Pane>
      ) : (
        <>
          <TwoWeeks
            tasks={topLevel}
            today={today}
            timeZone={timeZone}
            weekStart={weekStart}
            selected={pickedDay}
            onSelect={pickDay}
            dragging={drag !== null}
            over={drag?.over ?? null}
          />
          {topLevel.length === 0 ? (
            <Pane aria-label="Primeira tarefa" className="gap-5! py-6! md:p-8!">
              <div className="flex flex-col gap-2">
                <h2 className="m-0 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] md:text-[28px]">
                  {filteredWorkspace
                    ? `Nada em ${filteredWorkspace.name} ainda`
                    : 'O que você precisa fazer?'}
                </h2>
                <p className="m-0 text-[15px] text-fg-2">
                  Escreva do seu jeito. O app entende o dia, a hora, o espaço e a prioridade.
                </p>
              </div>
              <AddTask
                capture={capture}
                onAdd={add}
                label="Escreva a primeira tarefa"
                examples={EXAMPLES}
                large
              />
            </Pane>
          ) : (
            // Esc fecha os detalhes de qualquer campo deles, e também da linha que os abriu.
            // eslint-disable-next-line jsx-a11y/no-static-element-interactions
            <div
              ref={columns}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !aside) return
                refocus(`[data-open="${selectedId}"]`)
                select(null)
              }}
              className={
                aside
                  ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)]'
                  : noDate
                    ? 'grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.5fr)]'
                    : 'grid grid-cols-[minmax(0,1fr)]'
              }
            >
              <Pane
                aria-label="Lista de tarefas"
                className="gap-3.5! max-md:px-2.5! max-md:pt-2! max-md:pb-3.5!"
              >
                {/* No celular quem anota é o botão Capturar; o campo só aparece para um dia escolhido. */}
                <AddTask
                  capture={capture}
                  onAdd={add}
                  label={
                    future
                      ? `Adicionar para ${relativeDayLabel(pickedDay, today).toLocaleLowerCase('pt-BR')}`
                      : 'Adicionar tarefa: ligar para a gráfica sexta às 10h'
                  }
                  className={future ? 'max-md:px-2 max-md:pt-2.5' : 'max-md:hidden'}
                />
                <ViewFilter {...filterProps} />
                {pickedDay ? (
                  <OneDay
                    day={pickedDay}
                    tasks={inView}
                    filter={view.id === 'all' ? undefined : view.label}
                    line={line}
                    onAll={() => {
                      pickDay(null)
                      setViewId('all')
                    }}
                  />
                ) : listed.length ? (
                  <div className="flex flex-col gap-1.5 md:gap-2">
                    {listed.map((group) => (
                      <Group
                        key={group.id}
                        group={group}
                        line={line}
                        onBringToToday={(tasks) => mutations.reschedule(tasks, today, timeZone)}
                      />
                    ))}
                  </div>
                ) : view.id === 'all' ? (
                  <Nothing title="Nada com data marcada">O que você anotar para um dia aparece aqui.</Nothing>
                ) : (
                  <Nothing
                    title={`Nada em “${view.label}”`}
                    action={{ label: 'Ver todas', onClick: () => setViewId('all') }}
                  />
                )}
              </Pane>
              {aside ? (
                <aside
                  aria-label="Detalhes da tarefa"
                  className="pane sticky! top-5 flex max-h-[calc(100dvh-40px)] min-w-0 flex-col overflow-hidden"
                >
                  {details}
                </aside>
              ) : noDate ? (
                <NoDate tasks={noDate.items} line={line} />
              ) : null}
            </div>
          )}
        </>
      )}

      <WhenMenu
        task={whenTask}
        anchor={whenButton}
        tasks={open}
        today={today}
        timeZone={timeZone}
        agenda={agenda}
        onChoose={moveTo}
        onClose={() => setWhenId(null)}
      />

      {!wide ? (
        <Sheet low open={Boolean(details)} onClose={() => select(null)} label="Detalhes da tarefa">
          <div className="flex min-h-0 w-full flex-1 flex-col rounded-t-[26px] glass-strong md:rounded-widget">
            {details}
          </div>
        </Sheet>
      ) : null}

      {drag ? (
        <div aria-hidden="true" className="fixed inset-0 z-50 cursor-grabbing">
          <div
            ref={ghostRef}
            className="pointer-events-none fixed top-0 left-0 max-w-[300px] truncate rounded-control bg-pin-hover px-4 py-[11px] text-[14px] font-medium shadow-modal inset-ring inset-ring-line-strong"
          >
            {drag.task.title}
          </div>
        </div>
      ) : null}
    </>
  )
}

/** Os mesmos blocos, com o lugar do que vem: o número, os dias e as linhas. */
const Loading = () => (
  <div aria-label="Carregando tarefas" aria-busy="true" className="flex flex-col gap-3.5 md:gap-5">
    <Pane
      as="div"
      className="md:min-h-[342px] lg:min-h-[262px] lg:flex-row! lg:items-center lg:gap-[38px]! lg:px-[26px]!"
    >
      <div className="flex min-w-[178px] items-center gap-5 lg:flex-col lg:items-start lg:gap-4">
        <Skeleton className="h-[58px] w-11 md:h-[88px] md:w-16" />
        <Skeleton className="h-5 w-36" />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-7 items-end gap-2 md:grid-cols-[repeat(14,minmax(0,1fr))]">
        {[2, 4, 3, 1, 2, 0, 1, 3, 1, 2, 0, 1, 0, 0].map((n, i) => (
          <Skeleton key={i} className={i < 7 ? undefined : 'max-md:hidden'} style={{ height: 40 + n * 26 }} />
        ))}
      </div>
    </Pane>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.5fr)]">
      <Pane as="div" className="gap-5!">
        {[72, 54, 63, 48, 58].map((width) => (
          <Row key={width} width={width} />
        ))}
      </Pane>
      <Pane as="div" className="gap-5! max-xl:hidden">
        <Row width={70} />
        <Row width={52} />
      </Pane>
    </div>
  </div>
)

const Row = ({ width }: { width: number }) => (
  <div className="flex items-center gap-3">
    <Skeleton className="size-[26px] shrink-0 rounded-full!" />
    <div className="flex flex-1 flex-col gap-2">
      <Skeleton className="h-3.5" style={{ width: `${width}%` }} />
      <Skeleton className="h-3 w-1/4" />
    </div>
  </div>
)
