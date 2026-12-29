import { useNavigate } from 'react-router'

import { Button, SlideButton, Steps } from '@/components/ui'
import { useStartWorkout, workoutArt, type WorkoutOverview } from '@/features/workouts'

import { count } from '../labels'
import { ArtBlock, Block, BlockError, RowsSkeleton } from './parts'

const SHOWN = 3

/** O treino em andamento ou a próxima ficha do rodízio, e quantos a semana já teve. */
export function WorkoutPane({
  workouts,
  week,
}: {
  workouts: WorkoutOverview
  /** Quantos treinos a semana pede, se houver um hábito que se marca com eles. */
  week: { done: number; total: number } | null
}) {
  const navigate = useNavigate()
  const start = useStartWorkout()
  const { next, running, doneThisWeek, isError, refetch } = workouts
  if (running) {
    const total = running.plan.reduce((sum, e) => sum + e.sets, 0)
    const done = running.entries.length
    return (
      <ArtBlock
        title="Treino em andamento"
        headline={running.name}
        note={`${done} de ${total} séries feitas`}
        art={workoutArt}
      >
        <Steps className="mt-auto" steps={[{ value: total ? done / total : 0 }]} />
        <Button onClick={() => void navigate('/treinos/andamento')}>Continuar treino</Button>
      </ArtBlock>
    )
  }
  if (!next)
    return (
      <Block title="Próximo treino" link={{ to: '/treinos', label: 'Ver' }}>
        {isError ? (
          <BlockError what="os treinos" onRetry={refetch} />
        ) : (
          <RowsSkeleton label="Carregando treinos" />
        )}
      </Block>
    )
  return (
    <ArtBlock
      title="Próximo treino"
      headline={next.name}
      note={[next.focus, count(next.exercises.length, 'exercício', 'exercícios')].filter(Boolean).join(' · ')}
      art={workoutArt}
    >
      <ul className="m-0 flex list-none flex-col p-0 max-md:hidden">
        {next.exercises.slice(0, SHOWN).map((e) => (
          <li
            key={e.id}
            className="flex justify-between gap-3 border-t border-divider py-2.5 text-[13.5px] first:border-t-0"
          >
            <span className="min-w-0 break-words">{e.name}</span>
            <span className="shrink-0 whitespace-nowrap text-fg-3 tabular">
              {e.sets} × {e.reps}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-2">
        {week ? (
          <Steps steps={Array.from({ length: week.total }, (_, i) => ({ value: i < week.done ? 1 : 0 }))} />
        ) : null}
        <p className="m-0 text-[13px] text-fg-3">
          {week
            ? `${week.done} de ${count(week.total, 'treino', 'treinos')} na semana`
            : `${count(doneThisWeek, 'treino', 'treinos')} na semana`}
        </p>
      </div>
      <SlideButton onDone={() => start(next)}>Deslize para começar</SlideButton>
    </ArtBlock>
  )
}
