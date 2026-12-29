import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import {
  Button,
  EmptyState,
  ErrorState,
  fieldClass,
  IconChevronLeft,
  IconMore,
  IconWorkout,
  Led,
  Pane,
  Sheet,
  SheetTitle,
  Skeleton,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'

import { useSessionMutations, useWorkoutOverview, type WorkoutOverview } from '../hooks'
import {
  clock,
  entriesOf,
  formatNumber,
  isDone,
  kgLabel,
  nextExercise,
  nextSet,
  suggestion,
  withEntry,
} from '../logic'
import { LOAD_STEP, pastOf } from '../progress'
import { unlockSound } from '../sound'
import { type WorkoutSession } from '../types'
import { useRest } from '../useRest'
import { useWakeLock } from '../useWakeLock'
import { ExerciseList } from './ExerciseList'
import { RestDial } from './RestDial'
import { SessionEnd } from './SessionEnd'
import { SetPlates, WholeBar } from './SessionBar'
import { Stepper } from './Stepper'

const BACK =
  'grid size-[46px] shrink-0 place-items-center rounded-full text-fg-1 glass hover:border-line-strong focus-visible:shadow-focus'
const FRAME =
  'mx-auto flex w-full max-w-[600px] flex-1 flex-col gap-3 px-3.5 pt-3 md:gap-5 md:px-5 md:pb-8 min-[62.5rem]:max-w-[1120px]'
const SHEET =
  'flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[26px] px-[18px] pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] glass-strong *:shrink-0 md:rounded-widget md:p-6'
/** O botão principal muda de sentido sozinho: um toque dado para o de antes não vale para o novo. */
const SETTLE_MS = 350

/** Treino em andamento: uma mão só, com a ação principal sempre embaixo. */
export function SessionPage() {
  const overview = useWorkoutOverview()
  const { saving } = useSessionMutations()
  const { running } = overview
  if (running) return <Running key={running.id} session={running} overview={overview} />
  return (
    <div className={cn(FRAME, 'max-w-[480px]! gap-4! pb-5')}>
      <Link to="/treinos" aria-label="Voltar aos treinos" className={BACK}>
        <IconChevronLeft />
      </Link>
      <h1 className="sr-only">Treino em andamento</h1>
      {overview.isPending || saving ? (
        <div aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">Carregando o treino</span>
          <Skeleton className="h-12 rounded-full!" />
          <Skeleton className="h-9 w-3/5" />
          <Skeleton className="h-40 rounded-widget" />
          <Skeleton className="h-19 rounded-[24px]!" />
          <Skeleton className="h-19 rounded-[24px]!" />
        </div>
      ) : overview.isError ? (
        <ErrorState
          title="Não deu para abrir o treino"
          description="Confira a conexão e tente de novo."
          onRetry={overview.refetch}
        />
      ) : (
        <EmptyState
          tone="accent"
          icon={<IconWorkout size={24} />}
          title="Nenhum treino em andamento"
          description="Escolha uma ficha para começar."
          actions={
            <Link
              to="/treinos"
              className="inline-flex min-h-[46px] items-center rounded-full px-[18px] text-[14px] font-semibold btn-pill no-underline focus-visible:shadow-focus"
            >
              Ver fichas
            </Link>
          }
        />
      )}
    </div>
  )
}

function Elapsed({ since }: { since: string }) {
  const now = useNow(1000)
  return <>{clock(now.getTime() - Date.parse(since))}</>
}

type Draft = { key: string; reps: number; kg: number }

function Running({ session, overview }: { session: WorkoutSession; overview: WorkoutOverview }) {
  const navigate = useNavigate()
  const { update, finish, remove } = useSessionMutations()
  const wide = useMediaQuery('(min-width: 62.5rem)')
  const rest = useRest(session)
  /** Aberto pela lista. Um exercício já completo abre para corrigir. */
  const [picked, setPicked] = useState<{ id: string; fix: boolean } | null>(null)
  const [fixing, setFixing] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [sheet, setSheet] = useState<'list' | 'notes' | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useWakeLock()

  const { plan, entries } = session
  const latest = entries.reduce<(typeof entries)[number] | null>((a, e) => (!a || e.at > a.at ? e : a), null)
  const lastOne = plan.find((e) => e.id === latest?.exercise)
  // Sem escolha, o treino segue: o exercício da última série ou, com ele completo, o próximo.
  const natural = !lastOne ? plan[0] : isDone(session, lastOne) ? nextExercise(session, lastOne.id) : lastOne
  const chosen = plan.find((e) => e.id === picked?.id)
  const exercise = chosen && (picked?.fix || !isDone(session, chosen)) ? chosen : natural

  const pending = exercise ? nextSet(session, exercise) : null
  const current = fixing ?? pending ?? exercise?.sets ?? 0
  const correcting = current !== pending
  const resting = rest.endsAt !== null && !correcting
  const key = `${exercise?.id}:${current}`
  const values = draft?.key === key ? draft : exercise ? suggestion(session, exercise, current) : null
  const change = (patch: Partial<Draft>) => values && setDraft({ key, ...values, ...patch })

  const action = correcting ? 'fix' : resting ? 'rest' : 'set'
  const settled = useSettled(`${action}:${key}`)

  function open(id: string) {
    const target = plan.find((e) => e.id === id)
    setPicked({ id, fix: Boolean(target && isDone(session, target)) })
    setFixing(null)
    setSheet(null)
    rest.skip()
    // O painel devolve o foco ao fechar; o do exercício vem depois.
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }))
    window.scrollTo(0, 0)
  }

  function close(act: (session: WorkoutSession) => void) {
    act(session)
    void navigate('/treinos', { replace: true })
  }

  function advance() {
    if (!exercise || !values || !settled()) return
    unlockSound()
    if (action === 'rest') return rest.skip()
    const entry = {
      exercise: exercise.id,
      name: exercise.name,
      n: current,
      reps: values.reps,
      kg: values.kg,
      at: new Date().toISOString(),
    }
    update.mutate({ id: session.id, patch: { entries: withEntry(entries, entry) } })
    // Corrigido o que estava pronto, volta para onde o treino parou.
    setPicked(picked?.fix ? null : { id: exercise.id, fix: false })
    setFixing(null)
    setDraft(null)
  }

  const list = (
    <ExerciseList
      session={session}
      current={exercise?.id}
      onOpen={open}
      onNote={exercise ? () => setSheet('notes') : undefined}
      onFinish={exercise && entries.length ? () => close(finish) : undefined}
      onDiscard={() => close(remove)}
    />
  )
  const past = exercise ? pastOf(overview.everything, exercise)[0] : undefined
  const fresh = exercise ? !entriesOf(session, exercise.id).length : false

  return (
    <>
      <div className={FRAME}>
        <header className="flex items-center gap-3.5">
          <Link to="/treinos" aria-label="Voltar aos treinos" className={BACK}>
            <IconChevronLeft />
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <h1 className="m-0 truncate font-display text-[19px] leading-[1.3] font-semibold">
              {session.name}
            </h1>
            <p className="m-0 text-[13.5px] text-fg-2 tabular">
              <Elapsed since={session.started_at} /> de treino
            </p>
          </div>
          {wide ? (
            <span className="w-[46px]" />
          ) : (
            <Button variant="icon" aria-label="Exercícios e opções" onClick={() => setSheet('list')}>
              <IconMore />
            </Button>
          )}
        </header>
        <WholeBar
          session={session}
          turn={exercise && values ? { exercise: exercise.id, n: current, kg: values.kg } : null}
        />
        <div className="grid flex-1 gap-5 min-[62.5rem]:grid-cols-[minmax(0,1fr)_380px] min-[62.5rem]:items-start">
          <section
            aria-label={exercise ? 'Agora' : 'Fim do treino'}
            className={cn(
              'flex min-w-0 flex-col gap-4 md:pane md:gap-5 md:p-[26px] short:gap-2.5',
              rest.ended && 'md:animate-flash',
            )}
          >
            {exercise && values ? (
              <>
                <div>
                  <p className="m-0 text-[14px] text-fg-2">
                    {resting && fresh
                      ? 'Próximo exercício'
                      : `Exercício ${plan.indexOf(exercise) + 1} de ${plan.length}${
                          exercise.muscle ? `, ${exercise.muscle.toLocaleLowerCase('pt-BR')}` : ''
                        }`}
                  </p>
                  <h2
                    ref={title}
                    tabIndex={-1}
                    className="m-0 mt-[3px] mb-1.5 font-display text-[27px] leading-[1.12] font-semibold tracking-[-0.03em] break-words outline-none focus-visible:shadow-none md:text-[30px] short:text-[24px]"
                  >
                    {exercise.name}
                  </h2>
                  <p className="m-0 text-[14.5px] leading-normal text-fg-2 tabular">
                    <span role="status" className="font-semibold text-lume">
                      {rest.ended && !correcting ? 'Descanso encerrado. ' : ''}
                    </span>
                    {resting
                      ? `A seguir: série ${current}, ${values.reps} × ${kgLabel(values.kg)}`
                      : past
                        ? `Última vez: ${past.label}`
                        : 'Primeira vez neste exercício'}
                  </p>
                </div>
                <SetPlates
                  session={session}
                  exercise={exercise}
                  turn={{ exercise: exercise.id, n: current, kg: values.kg }}
                  status={correcting ? 'corrigir' : resting ? 'a seguir' : 'agora'}
                  onFix={setFixing}
                />
                {resting && rest.endsAt !== null ? (
                  <RestDial endsAt={rest.endsAt} total={rest.total} onAdd={rest.add} />
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <Stepper
                      key={`${key}:kg`}
                      label="Carga em kg"
                      stepLabel={`${LOAD_STEP} kg`}
                      unit={values.kg ? 'kg' : 'sem carga'}
                      step={LOAD_STEP}
                      max={1000}
                      decimal
                      value={values.kg}
                      onChange={(kg) => change({ kg })}
                    >
                      <Led
                        text={String(Math.round(values.kg * 100) / 100)}
                        className="h-11 min-w-0 shrink! short:h-9"
                      />
                    </Stepper>
                    <Stepper
                      key={`${key}:reps`}
                      label="Repetições"
                      stepLabel="uma repetição"
                      unit={values.reps === 1 ? 'repetição' : 'repetições'}
                      step={1}
                      max={200}
                      value={values.reps}
                      onChange={(reps) => change({ reps })}
                    >
                      <b
                        aria-hidden="true"
                        className="font-display text-[46px] leading-none font-semibold tracking-[-0.045em] text-fg-1 tabular short:text-[38px]"
                      >
                        {formatNumber(values.reps)}
                      </b>
                    </Stepper>
                  </div>
                )}
                <div className="z-10 max-md:sticky max-md:bottom-0 max-md:-mx-3.5 max-md:mt-auto max-md:bg-linear-to-t max-md:from-bg max-md:from-78% max-md:to-transparent max-md:px-3.5 max-md:pt-3.5 max-md:pb-[calc(18px+env(safe-area-inset-bottom))] short:pt-2.5 short:pb-[calc(12px+env(safe-area-inset-bottom))]">
                  <Button
                    variant={action === 'rest' ? 'glass' : 'primary'}
                    className="min-h-16! w-full rounded-[22px]! text-[17px]!"
                    onClick={advance}
                  >
                    {action === 'fix'
                      ? `Salvar série ${current}`
                      : action === 'rest'
                        ? `Começar série ${current}`
                        : `Concluir série ${current}`}
                  </Button>
                </div>
              </>
            ) : (
              <SessionEnd
                session={session}
                history={overview.everything}
                now={overview.now}
                onNote={() => setSheet('notes')}
                onFinish={() => close(finish)}
              />
            )}
          </section>
          {wide ? (
            <Pane as="aside" aria-labelledby="exercicios" className="gap-1.5! px-4! py-[18px]!">
              <h2 id="exercicios" className="m-0 px-2 pb-1.5 font-display text-[18px] font-semibold">
                Exercícios
              </h2>
              {list}
            </Pane>
          ) : null}
        </div>
      </div>

      {sheet === 'list' ? (
        <Sheet low open onClose={() => setSheet(null)} label="Exercícios">
          <div className={SHEET}>
            <SheetTitle onClose={() => setSheet(null)}>Exercícios</SheetTitle>
            <div className="-mx-2">{list}</div>
          </div>
        </Sheet>
      ) : null}
      {sheet === 'notes' ? (
        <NotesSheet
          notes={session.notes}
          onClose={() => setSheet(null)}
          onSave={(notes) => {
            if (notes !== session.notes) update.mutate({ id: session.id, patch: { notes } })
            setSheet(null)
          }}
        />
      ) : null}
    </>
  )
}

/** Diz se o botão já está com o mesmo sentido há tempo bastante para o toque ser para ele. */
function useSettled(meaning: string) {
  const since = useRef({ meaning, at: -Infinity })
  useEffect(() => {
    if (since.current.meaning !== meaning) since.current = { meaning, at: performance.now() }
  }, [meaning])
  return () => performance.now() - since.current.at > SETTLE_MS
}

function NotesSheet({
  notes,
  onSave,
  onClose,
}: {
  notes: string
  onSave: (notes: string) => void
  onClose: () => void
}): ReactNode {
  const [text, setText] = useState(notes)
  return (
    <Sheet low open onClose={onClose} label="Observação do treino">
      <form
        className={SHEET}
        onSubmit={(event) => {
          event.preventDefault()
          onSave(text.trim())
        }}
      >
        <SheetTitle onClose={onClose}>Observação do treino</SheetTitle>
        <textarea
          data-autofocus=""
          aria-label="Observação"
          placeholder="Como foi, dor, ajuste de banco"
          value={text}
          maxLength={5000}
          onChange={(event) => setText(event.target.value)}
          className={cn(fieldClass, 'min-h-40 py-2.5 max-md:text-[16px]')}
        />
        <Button type="submit">Salvar</Button>
      </form>
    </Sheet>
  )
}
