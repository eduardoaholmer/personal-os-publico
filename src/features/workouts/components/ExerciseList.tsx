import { Button, IconPencil } from '@/components/ui'

import { entriesOf, isDone, planLabel } from '../logic'
import { plateHeight, platesOf, topLoad } from '../plates'
import { type WorkoutSession } from '../types'
import { Plate } from './Plate'

/** Os exercícios do treino: ir para outro, anotar, encerrar antes ou descartar. */
export function ExerciseList({
  session,
  current,
  onOpen,
  onNote,
  onFinish,
  onDiscard,
}: {
  session: WorkoutSession
  current: string | undefined
  onOpen: (id: string) => void
  /** Sem estes, o fim do treino já mostra os próprios botões. */
  onNote?: () => void
  onFinish?: () => void
  onDiscard: () => void
}) {
  const plates = platesOf(session)
  const top = topLoad(plates.flatMap(({ sets }) => sets.map((s) => s.kg)))
  return (
    <>
      <ul className="m-0 flex list-none flex-col p-0">
        {plates.map(({ exercise, sets }) => {
          const done = isDone(session, exercise)
          return (
            <li key={exercise.id}>
              <button
                type="button"
                aria-current={exercise.id === current ? 'true' : undefined}
                onClick={() => onOpen(exercise.id)}
                className="flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 bg-transparent p-2 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus! aria-current:bg-lume/7 aria-current:inset-ring aria-current:inset-ring-lume/28"
              >
                <span
                  aria-hidden="true"
                  className="flex h-[34px] w-11 shrink-0 items-center justify-center gap-0.5"
                >
                  {sets.map(({ n, kg, entry }) => (
                    <Plate
                      key={n}
                      tone={entry ? 'flat' : 'hole'}
                      height={plateHeight(kg, top)}
                      className="min-w-px shrink basis-[7px] rounded-[3px]"
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[14.5px] leading-[1.3] font-semibold break-words">
                    {exercise.name}
                  </b>{' '}
                  <small className="text-[13px] text-fg-2 tabular">{planLabel(exercise)}</small>
                </span>{' '}
                <span
                  className={
                    done
                      ? 'text-[13px] whitespace-nowrap text-success-soft'
                      : 'text-[13px] whitespace-nowrap text-fg-2 tabular'
                  }
                >
                  {done ? '✓ Feito' : `${entriesOf(session, exercise.id).length} de ${exercise.sets}`}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-1.5 flex flex-col gap-1 border-t border-divider px-2 pt-3">
        {onNote ? (
          <Button variant="text" size="sm" onClick={onNote}>
            <IconPencil size={16} />
            {session.notes ? 'Editar observação' : 'Anotar observação'}
          </Button>
        ) : null}
        <div className="flex gap-2">
          {onFinish ? (
            <Button variant="glass" className="flex-1 px-2.5!" onClick={onFinish}>
              Encerrar agora
            </Button>
          ) : null}
          <Button variant="text" className="flex-1 px-2.5! text-danger-soft!" onClick={onDiscard}>
            Descartar treino
          </Button>
        </div>
      </div>
    </>
  )
}
