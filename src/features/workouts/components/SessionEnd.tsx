import { type ReactNode, useEffect, useRef } from 'react'

import { Button, IconPencil, SlideButton } from '@/components/ui'

import { count } from '../labels'
import { durationLabel, finishTime, formatNumber, kgLabel, volumeOf } from '../logic'
import { recordsBySession } from '../progress'
import { type WorkoutSession } from '../types'
import { Plate } from './Plate'

/** Todas as séries feitas: os totais, os recordes e o deslizar que encerra. */
export function SessionEnd({
  session,
  history,
  now,
  onNote,
  onFinish,
}: {
  session: WorkoutSession
  /** Os treinos já encerrados: é contra eles que a carga de hoje é recorde. */
  history: WorkoutSession[]
  now: Date
  onNote: () => void
  onFinish: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  const { entries, plan } = session
  const records = recordsBySession([...history, session]).get(session.id) ?? new Set<string>()
  const broken = plan.filter((e) => records.has(e.id))
  const length = Date.parse(finishTime(session, now)) - Date.parse(session.started_at)
  return (
    <>
      <div>
        <h2
          ref={title}
          tabIndex={-1}
          className="m-0 font-display text-[27px] leading-[1.12] font-semibold tracking-[-0.03em] outline-none focus-visible:shadow-none md:text-[30px]"
        >
          Treino completo
        </h2>
        <p className="m-0 mt-1.5 text-[14.5px] leading-normal text-fg-2">
          A maior carga de cada exercício fica na ficha para a próxima vez.
        </p>
      </div>
      <dl className="m-0 grid grid-cols-3 gap-2 md:gap-3">
        <Total name="de treino">{durationLabel(length)}</Total>
        <Total name={entries.length === 1 ? 'série' : 'séries'}>{entries.length}</Total>
        <Total name="kg levantados">{formatNumber(volumeOf(entries))}</Total>
      </dl>
      {broken.length ? (
        <ul
          aria-label={count(broken.length, 'recorde', 'recordes')}
          className="m-0 flex list-none flex-col gap-2 p-0"
        >
          {broken.map((exercise) => (
            <li key={exercise.id} className="flex items-center gap-3 text-[14.5px] leading-normal text-fg-2">
              <span aria-hidden="true" className="flex h-[26px]">
                <Plate tone="done" className="w-[9px] rounded-[3px]" />
              </span>
              <span className="min-w-0 break-words">
                <b className="font-semibold text-fg-1">{exercise.name}</b> chegou a{' '}
                {kgLabel(Math.max(...entries.filter((e) => e.exercise === exercise.id).map((e) => e.kg)))}, a
                maior carga até hoje
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-col gap-3 max-md:sticky max-md:bottom-0 max-md:-mx-3.5 max-md:mt-auto max-md:bg-linear-to-t max-md:from-bg max-md:from-78% max-md:to-transparent max-md:px-3.5 max-md:pt-3.5 max-md:pb-[calc(14px+env(safe-area-inset-bottom))]">
        <SlideButton onDone={onFinish}>Deslize para encerrar</SlideButton>
        <Button variant="text" size="sm" className="self-center" onClick={onNote}>
          <IconPencil size={16} />
          {session.notes ? 'Editar observação' : 'Anotar observação'}
        </Button>
      </div>
    </>
  )
}

const Total = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex flex-col-reverse justify-end rounded-[18px] bg-fill py-3.5 pr-2.5 pl-3 inset-ring inset-ring-line md:p-4">
    <dt className="text-[13.5px] leading-[1.35] text-fg-2">{name}</dt>
    <dd className="m-0 mb-[3px] font-display text-[23px] leading-[1.1] font-semibold tracking-[-0.04em] whitespace-nowrap md:text-[28px]">
      {children}
    </dd>
  </div>
)
