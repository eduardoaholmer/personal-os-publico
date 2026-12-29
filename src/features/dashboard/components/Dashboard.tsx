import { type ReactNode, useRef, useState } from 'react'

import { Button, Skeleton } from '@/components/ui'
import { useMealOverview } from '@/features/food'
import { useHabitOverview, workoutWeek } from '@/features/habits'
import { useIdeaOverview } from '@/features/ideas'
import { useLibraryOverview } from '@/features/library'
import { useRepos } from '@/features/projects'
import { useStudyOverview } from '@/features/studies'
import { useWorkoutOverview } from '@/features/workouts'
import { useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'

import { fit } from '../fit'
import { useFailed, useSettled, useSlide, useWidgetLayout } from '../hooks'
import { type WidgetId } from '../layout'
import { milestoneNotices, publishNotices, stalledNotice, topNotices } from '../notices'
import { useDashboardData } from '../useDashboardData'
import { useDay } from '../useDay'
import { EditPanel } from './EditPanel'
import { FirstDay, type Guide } from './FirstDay'
import { HabitsPane } from './HabitsPane'
import { IdeasPane } from './IdeasPane'
import { LookPane } from './LookPane'
import { MealsPane } from './MealsPane'
import { NotesPane } from './NotesPane'
import { NowPane } from './NowPane'
import { ProjectsPane } from './ProjectsPane'
import { ReadingPane } from './ReadingPane'
import { ShortcutsPane } from './ShortcutsPane'
import { StudiesPane } from './StudiesPane'
import { TasksPane } from './TasksPane'
import { WorkoutPane } from './WorkoutPane'

type Props = {
  greeting: string
  date: string
  /** Os primeiros passos, enquanto não existe nenhuma tarefa. */
  guide?: Guide
}

/** O que precisa de atenção agora, no topo; o resto do dia em blocos que se encaixam. */
export function Dashboard({ greeting, date, guide }: Props) {
  const layout = useWidgetLayout()
  const data = useDashboardData()
  const workouts = useWorkoutOverview()
  const habits = useHabitOverview()
  const meals = useMealOverview()
  const studies = useStudyOverview()
  const ideas = useIdeaOverview()
  const library = useLibraryOverview()
  const repos = useRepos()
  const day = useDay({ data, meals, studies })
  const { filter } = useWorkspaceFilter()
  // Espera a ordem salva e os módulos, para os blocos não pularem depois de aparecer.
  const settled = useSettled(
    layout.isPending ||
      habits.isPending ||
      meals.isPending ||
      workouts.isPending ||
      studies.isPending ||
      ideas.isPending ||
      library.isPending ||
      repos.isPending,
  )
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)

  // A alimentação não tem espaço: só aparece em "Todos os espaços".
  const withMeals = filter === 'all'
  const notices = topNotices(
    [
      publishNotices(
        data.projects.map(({ project }) => project),
        repos.data ?? [],
        data,
      ),
      withMeals ? meals.notices : [],
      milestoneNotices(
        data.projects.map(({ project, progress }) => ({ project, next: progress.next })),
        data.open,
        data.today,
      ),
      studies.notices,
      stalledNotice(data.open, data.today, data.timeZone),
    ],
    data.today,
  )

  // Blocos que só existem com o que mostrar. O que não carregou aparece, para poder tentar de novo.
  const failed = {
    habitos: useFailed(habits),
    refeicoes: useFailed(meals),
    treino: useFailed(workouts),
    estudos: useFailed(studies),
    ideias: useFailed(ideas),
    biblioteca: useFailed(library),
  }
  const useful: Partial<Record<WidgetId, boolean>> = {
    olhar: notices.length > 0,
    habitos: habits.habits.length > 0 || failed.habitos,
    refeicoes: withMeals && (meals.started || failed.refeicoes),
    treino: Boolean(workouts.next || workouts.running) || failed.treino,
    estudos: Boolean(studies.next || studies.runningCourse) || failed.estudos,
    ideias: ideas.open.length > 0 || failed.ideias,
    leituras: library.pile.length > 0 || failed.biblioteca,
    atalhos: library.shortcuts.length > 0,
  }
  const waiting = layout.entries.map(({ id }) => id).filter((id) => useful[id] === false)
  const ids = layout.entries.filter(({ id, hidden }) => !hidden && useful[id] !== false).map(({ id }) => id)
  const cells = fit(ids, layout.breakpoint)
  useSlide(grid, `${layout.breakpoint}:${ids.join()}`)

  const firstDay = guide && settled && !day.isPending && !day.isError && day.items.length === 0
  const render: Record<WidgetId, (width: number) => ReactNode> = {
    tarefas: () => <TasksPane data={data} first={Boolean(firstDay)} />,
    olhar: () => <LookPane notices={notices} />,
    habitos: () => <HabitsPane habits={habits} />,
    refeicoes: () => <MealsPane meals={meals} />,
    treino: () => (
      <WorkoutPane workouts={workouts} week={workoutWeek(habits.habits, habits.today, habits.weekStart)} />
    ),
    estudos: () => <StudiesPane studies={studies} />,
    projetos: () => <ProjectsPane data={data} />,
    notas: (width) => <NotesPane data={data} wide={width === 12 && layout.breakpoint !== 'mobile'} />,
    ideias: () => <IdeasPane ideas={ideas} />,
    leituras: () => <ReadingPane library={library} />,
    atalhos: () => <ShortcutsPane library={library} />,
  }

  function close() {
    setEditing(false)
    editButton.current?.focus()
  }

  return (
    <>
      <header className="flex items-end justify-between gap-4 px-1 pt-1.5">
        <div className="flex min-w-0 flex-col gap-x-3.5 gap-y-0.5 md:flex-row md:flex-wrap md:items-baseline">
          <h1 className="m-0 min-w-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] break-words md:text-[36px]">
            {greeting}
          </h1>
          <p className="m-0 text-[15px] text-fg-3 md:text-[17px]">{date}</p>
        </div>
        {firstDay ? null : (
          <Button
            ref={editButton}
            variant="glass"
            aria-haspopup="dialog"
            aria-expanded={editing}
            aria-label="Editar blocos"
            onClick={() => (editing ? close() : setEditing(true))}
          >
            Editar
          </Button>
        )}
      </header>
      <WorkspaceFilter className="lg:hidden" />
      {firstDay ? (
        <FirstDay {...guide} />
      ) : (
        <NowPane day={day} data={data} habits={habits} meals={meals} studies={studies} settled={settled} />
      )}
      {!settled ? (
        <GridSkeleton />
      ) : ids.length === 0 ? (
        <p className="pane m-0 p-8 text-center text-ui text-fg-2">
          Nenhum bloco à vista. Use “Editar” para mostrar algum.
        </p>
      ) : (
        <div ref={grid} className="relative grid grid-cols-12 gap-3.5 md:gap-5">
          {ids.map((id, i) => {
            const { width, tall } = cells[i] ?? { width: 12, tall: false }
            return (
              <div
                key={id}
                data-widget={id}
                className="min-w-0"
                style={{ gridColumn: `span ${width}`, gridRow: tall ? 'span 2' : undefined }}
              >
                {render[id](width)}
              </div>
            )
          })}
        </div>
      )}
      {editing ? (
        <EditPanel
          entries={layout.entries}
          waiting={waiting}
          customized={layout.customized}
          onChange={layout.save}
          onReset={layout.reset}
          onClose={close}
        />
      ) : null}
    </>
  )
}

/** O contorno dos blocos aparece na hora, no lugar em que o padrão os põe. */
const GridSkeleton = () => (
  <div
    aria-label="Carregando os blocos"
    aria-busy="true"
    className="grid gap-3.5 md:grid-cols-2 md:gap-5 xl:grid-cols-12"
  >
    <Skeleton className="h-[420px] rounded-widget md:row-span-2 xl:col-span-7" />
    <Skeleton className="h-[200px] rounded-widget xl:col-span-5" />
    <Skeleton className="h-[200px] rounded-widget xl:col-span-5" />
  </div>
)
