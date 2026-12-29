import { useSearchParams } from 'react-router'

import { Button, ErrorState, Pane, Skeleton, useCountUp } from '@/components/ui'
import { useProjects } from '@/features/projects'
import { cn } from '@/lib/cn'
import { shortDate } from '@/lib/dates'

import { type GoalView, type HabitOverview, useGoalOverview, useHabits } from '../hooks'
import { goalPace } from '../logic'
import { GoalForm } from './GoalForm'

/** Mais traços que isto não se contam: cada um passa a valer vários. */
const MAX_TICKS = 50
const COUNT_MS = 420

/** Metas: sempre contam algo que já está no app. */
export function Goals({ overview, className }: { overview: HabitOverview; className?: string }) {
  const { goals, isPending, isError, refetch } = useGoalOverview(overview)
  const habits = useHabits().data ?? []
  const projects = useProjects().data ?? []
  const [params, setParams] = useSearchParams()
  const formId = params.get('meta')
  const editing = goals.find((g) => g.id === formId)
  const { today } = overview

  function countsText(goal: GoalView): string {
    if (goal.source === 'workouts') return 'Conta os treinos terminados'
    if (goal.source === 'habit') {
      const habit = habits.find((h) => h.id === goal.habit_id)
      return habit ? `Conta os dias de “${habit.name}”` : 'Conta um hábito apagado'
    }
    const project = projects.find((p) => p.id === goal.project_id)
    return project ? `Conta as tarefas do projeto ${project.name}` : 'Conta um projeto apagado'
  }

  const paced = goals.some((g) => g.count < g.target && goalPace(g, g.count, today))

  return (
    <Pane aria-labelledby="metas" className={cn('gap-2.5!', className)}>
      <div className="flex min-h-6 items-center gap-3">
        <h2 id="metas" className="m-0 flex-1 font-display text-widget">
          Metas
        </h2>
        <Button
          variant="text"
          size="sm"
          className="-my-3 -mr-3.5 text-[14px]!"
          onClick={() => setParams({ meta: 'nova' })}
        >
          Nova meta
        </Button>
      </div>
      {isPending ? (
        <div aria-busy="true" className="flex flex-col gap-3 pt-2">
          <span className="sr-only">Carregando metas</span>
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Não deu para carregar as metas"
          description="Confira a conexão e tente de novo."
          onRetry={refetch}
        />
      ) : goals.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {goals.map((goal) => (
            <li key={goal.id} className="border-t border-divider first:border-t-0">
              <GoalRow
                goal={goal}
                today={today}
                counts={countsText(goal)}
                onEdit={() => setParams({ meta: goal.id })}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[14.5px] leading-[1.55] text-fg-2">
          Uma meta conta treinos, dias de um hábito ou tarefas de um projeto. Você diz até quando, e ela
          mostra se está no ritmo.
        </p>
      )}
      {paced ? (
        <p className="m-0 mt-auto flex items-center gap-[9px] text-[13px] text-fg-2">
          <i
            aria-hidden="true"
            className="ml-0.5 h-[15px] w-[3px] shrink-0 rounded-full bg-lume shadow-lume"
          />
          onde você estaria hoje indo sempre no mesmo passo
        </p>
      ) : null}
      {formId && (formId === 'nova' || editing) ? (
        <GoalForm
          key={formId}
          goal={editing}
          countsText={editing ? countsText(editing) : undefined}
          today={today}
          onClose={() => setParams({}, { replace: true })}
        />
      ) : null}
    </Pane>
  )
}

function GoalRow({
  goal,
  today,
  counts,
  onEdit,
}: {
  goal: GoalView
  today: string
  counts: string
  onEdit: () => void
}) {
  const { count, target } = goal
  const shown = useCountUp(count, COUNT_MS)
  const left = Math.max(0, target - count)
  const pace = left ? goalPace(goal, count, today) : null
  const ticks = Math.min(target, MAX_TICKS)
  const full = Math.round((Math.min(count, target) / target) * ticks)
  const date = (day: string) => shortDate(day, Number(today.slice(0, 4)))

  let status: string
  if (!left) status = '✓ Cumprida'
  else if (pace)
    status = pace.ahead
      ? `${Math.abs(pace.ahead)} ${pace.ahead > 0 ? 'à frente' : 'atrás'} do ritmo`
      : 'No ritmo'
  else if (goal.ends_on && goal.ends_on < today) status = `Terminou em ${date(goal.ends_on)}`
  else if (today < goal.starts_on) status = `Começa em ${date(goal.starts_on)}`
  else status = `${left === 1 ? 'Falta' : 'Faltam'} ${left}`

  return (
    <button
      type="button"
      title="Editar meta"
      onClick={onEdit}
      className="-mx-2.5 flex w-[calc(100%+20px)] cursor-pointer flex-col gap-2.5 rounded-control border-0 bg-transparent px-2.5 pt-[15px] pb-3.5 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus"
    >
      <span className="flex w-full items-baseline justify-between gap-3 text-[15px]">
        <b className="min-w-0 font-semibold break-words">{goal.name} </b>
        <span className="shrink-0 text-[13px] text-fg-2">
          <b
            aria-hidden="true"
            className="font-display text-[22px] leading-none font-semibold tracking-[-0.03em] text-fg-1 tabular"
          >
            {Math.round(shown)}
          </b>
          <span className="sr-only">{count}</span> de {target}{' '}
        </span>
      </span>
      <span aria-hidden="true" className="relative flex h-6 w-full items-center gap-0.5">
        {Array.from({ length: ticks }, (_, i) => (
          <i
            key={i}
            className={cn(
              'block h-3.5 min-w-0 flex-1 rounded-[3px]',
              i < full ? 'bg-linear-to-b from-tick-on to-tick-busy' : 'bg-agenda-bar/17',
            )}
          />
        ))}
        {pace ? (
          <i
            className="absolute inset-y-0 -ml-[1.5px] w-[3px] rounded-full bg-lume shadow-lume ring-2 ring-pin-past"
            style={{ left: `${(pace.expected / target) * 100}%` }}
          />
        ) : null}
      </span>
      <span className="flex w-full justify-between gap-3 text-[13px] text-fg-2">
        <b
          className={cn(
            'shrink-0 font-semibold',
            pace && pace.ahead < 0 ? 'text-warning-fg' : 'text-tick-on',
          )}
        >
          {status}{' '}
        </b>
        <span className="text-right">
          {pace
            ? `${left === 1 ? 'falta 1' : `faltam ${left}`} ${pace.daysLeft === 1 ? 'e termina hoje' : `em ${pace.daysLeft} dias`}`
            : counts.charAt(0).toLowerCase() + counts.slice(1)}
        </span>
      </span>
    </button>
  )
}
