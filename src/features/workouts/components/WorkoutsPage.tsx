import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { Button, ErrorState, IconClose, IconPlus, Pane, Sheet, SheetTitle, Skeleton } from '@/components/ui'
import { useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { type WorkoutDraft } from '../draft'
import { useRaiseLoad, useWorkoutOverview, useWorkouts } from '../hooks'
import { setsOf } from '../plates'
import { nextLoad, pastOf } from '../progress'
import { type Exercise, type WorkoutSession } from '../types'
import { Done } from './Done'
import { BarLoading, Hero, HERO_PANE } from './Hero'
import { FirstWorkout, LinesForm } from './LinesForm'
import { Loads } from './Loads'
import { WorkoutForm } from './WorkoutForm'

const SHEET =
  'flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[26px] px-[18px] pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] glass-strong *:shrink-0 md:rounded-widget md:p-[26px]'

/** Treinos: a ficha como barra carregada, as cargas do exercício escolhido e os treinos feitos. */
export function WorkoutsPage() {
  const overview = useWorkoutOverview()
  const all = useWorkouts()
  const { workspace } = useWorkspaceFilter()
  const raiseLoad = useRaiseLoad()
  const phone = !useMediaQuery('(min-width: 768px)')
  const wide = useMediaQuery('(min-width: 73.75rem)')
  const [params, setParams] = useSearchParams()
  const [ficha, setFicha] = useState<string | null>(null)
  const [raised, setRaised] = useState<string[]>([])
  const [draft, setDraft] = useState<WorkoutDraft | undefined>()
  const { workouts, running, history, next } = overview

  const formId = params.get('ficha')
  const editing = workouts.find((w) => w.id === formId)
  const exerciseId = params.get('exercicio')
  const workout = workouts.find((w) => w.id === ficha) ?? next
  const picked = workout?.exercises.find((e) => e.id === exerciseId)
  const shown = picked ?? (phone ? undefined : workout?.exercises[0])
  const loads = useMemo(
    () =>
      (workout?.exercises ?? []).map((exercise) => ({
        exercise,
        // Durante um treino a carga muda por lá: ao encerrar, a ficha fica com a que foi feita.
        raise: running ? null : nextLoad(exercise, pastOf(history, exercise)),
      })),
    [history, running, workout],
  )

  const close = () => setParams({}, { replace: true })
  function onRaise(exercise: Exercise, kg: number) {
    if (!workout) return
    raiseLoad(workout, exercise, kg)
    setRaised((ids) => [...ids, exercise.id])
  }
  const lines = {
    overview,
    max: phone ? 6 : 4,
    onCreated: (id: string) => {
      setFicha(id)
      close()
    },
    onFields: (written: WorkoutDraft) => {
      setDraft(written)
      setParams({ ficha: 'campos' }, { replace: true })
    },
  }
  const ready = !overview.isPending && !overview.isError

  return (
    <>
      <header className="flex min-h-[46px] items-center justify-between gap-3 px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Treinos
        </h1>
        {ready && workouts.length ? (
          <Button variant="glass" onClick={() => setParams({ ficha: 'nova' })}>
            <IconPlus size={16} />
            Nova ficha
          </Button>
        ) : null}
      </header>
      <WorkspaceFilter className="lg:hidden" />
      {running ? <Running session={running} /> : null}
      {overview.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar os treinos"
            description="Confira a conexão e tente de novo. O que você já registrou está salvo."
            onRetry={overview.refetch}
          />
        </Pane>
      ) : overview.isPending ? (
        <Loading />
      ) : (
        <div className="grid gap-3.5 md:gap-5 min-[73.75rem]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {workout ? (
            <Hero
              overview={overview}
              workout={workout}
              loads={loads}
              selected={shown?.id}
              raised={raised}
              phone={phone}
              wide={wide}
              onWorkout={(id) => {
                setFicha(id)
                if (exerciseId) close()
              }}
              onSelect={(id) => setParams({ exercicio: id }, { replace: !phone })}
              onRaise={onRaise}
              onEdit={() => setParams({ ficha: workout.id })}
            />
          ) : (
            <FirstWorkout
              {...lines}
              space={all.data?.some((w) => !w.deleted_at) ? workspace?.name : undefined}
            />
          )}
          {!phone && shown ? (
            <Pane aria-label={`Cargas de ${shown.name}`} className="self-start">
              <Loads exercise={shown} overview={overview} onRaise={onRaise} />
            </Pane>
          ) : null}
          {workout || history.length ? <Done overview={overview} /> : null}
        </div>
      )}

      {phone && picked ? (
        <Sheet low open onClose={close} label={`Cargas de ${picked.name}`}>
          <div className={SHEET}>
            <Loads
              exercise={picked}
              overview={overview}
              onRaise={onRaise}
              close={
                <Button
                  variant="text"
                  size="sm"
                  className="-my-3 -mr-3 size-11 self-start px-0! text-fg-1!"
                  aria-label="Fechar"
                  onClick={close}
                >
                  <IconClose />
                </Button>
              }
            />
          </div>
        </Sheet>
      ) : null}
      {ready && formId === 'nova' ? (
        <Sheet low wide open onClose={close} label="Nova ficha">
          <div className={SHEET}>
            <SheetTitle onClose={close}>Nova ficha</SheetTitle>
            <LinesForm {...lines} focus />
          </div>
        </Sheet>
      ) : null}
      {ready && (editing || formId === 'campos') ? (
        <WorkoutForm
          key={formId}
          workout={editing}
          initial={editing ? undefined : draft}
          nextPosition={Math.max(0, ...workouts.map((w) => w.position)) + 1}
          onClose={close}
        />
      ) : null}
    </>
  )
}

/** O treino que ficou aberto. Aparece com qualquer filtro. */
function Running({ session }: { session: WorkoutSession }) {
  const navigate = useNavigate()
  return (
    <Pane
      aria-label="Treino em andamento"
      className="flex-row! flex-wrap items-center gap-x-5! gap-y-3! max-md:flex-col! max-md:items-stretch!"
    >
      <p className="m-0 min-w-0 flex-1 text-[13.5px] text-fg-2">
        <b className="block font-display text-[18px] leading-[1.35] font-semibold break-words text-fg-1">
          {session.name} em andamento
        </b>{' '}
        {session.entries.length} de {setsOf(session.plan)} séries feitas
      </p>
      <Button onClick={() => void navigate('/treinos/andamento')}>Continuar treino</Button>
    </Pane>
  )
}

/** A barra já aparece, vazia. As anilhas entram quando a ficha chega. */
function Loading() {
  return (
    <div aria-busy="true" className="grid gap-3.5 md:gap-5">
      <span className="sr-only">Carregando treinos</span>
      <Pane as="div" className={HERO_PANE}>
        <div className="flex min-h-[50px] items-center gap-5 md:min-h-[62px]">
          <Skeleton className="h-[46px] w-10 md:h-[58px] md:w-12" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-[46px] w-full max-w-[420px] rounded-full!" />
        <BarLoading />
        <Skeleton className="h-[60px] w-full rounded-full! md:max-w-[360px]" />
      </Pane>
    </div>
  )
}
