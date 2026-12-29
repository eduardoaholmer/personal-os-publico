import { useMemo, useState } from 'react'

import { Button, Pane } from '@/components/ui'
import { addDays, localDateKey } from '@/lib/dates'

import { useSessionMutations, type WorkoutOverview } from '../hooks'
import { count, dayTitle } from '../labels'
import { durationLabel, setsLabel } from '../logic'
import { plateHeight, platesOf, topLoad } from '../plates'
import { recordsBySession } from '../progress'
import { type Entry, type WorkoutSession } from '../types'
import { Plate } from './Plate'

const FIRST = 6
const MORE = 12
const MONTHS_3 = 90

/** Os treinos encerrados, do mais novo ao mais antigo. Tocar abre as séries, os recordes e a observação. */
export function Done({ overview }: { overview: WorkoutOverview }) {
  const { history, today, timeZone } = overview
  const { remove } = useSessionMutations()
  const [open, setOpen] = useState<string | null>(null)
  const [shown, setShown] = useState(FIRST)
  const records = useMemo(() => recordsBySession(history), [history])
  const dayOf = (session: WorkoutSession) => localDateKey(new Date(session.started_at), timeZone)
  const since = addDays(today, -MONTHS_3)
  const recent = history.filter((s) => dayOf(s) > since).length

  return (
    <Pane aria-label="Treinos feitos" className="gap-2! self-start">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="m-0 font-display text-[18px] leading-[1.3] font-semibold md:text-widget">
          Treinos feitos
        </h2>
        {recent ? <span className="text-[13px] text-fg-3">{recent} em três meses</span> : null}
      </div>
      {history.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {history.slice(0, shown).map((session) => {
            const broken = records.get(session.id) ?? new Set<string>()
            const expanded = open === session.id
            const length = Date.parse(session.finished_at as string) - Date.parse(session.started_at)
            return (
              <li key={session.id} className="border-t border-divider first:border-t-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : session.id)}
                  className="-mx-2.5 flex min-h-[68px] w-[calc(100%+20px)] cursor-pointer items-center gap-2.5 rounded-[14px] border-0 bg-transparent px-2.5 py-3 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus md:gap-3.5"
                >
                  <span className="min-w-0 flex-1">
                    <b className="block text-[15px] font-semibold break-words">{session.name}</b>{' '}
                    <small className="block text-[13px] text-fg-2 tabular">
                      {[
                        dayTitle(dayOf(session), today),
                        durationLabel(length),
                        broken.size ? count(broken.size, 'recorde', 'recordes') : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </small>
                  </span>
                  <Mini session={session} />
                </button>
                {expanded ? (
                  <div className="flex flex-col gap-[7px] pt-0.5 pb-3.5 text-[14px]">
                    {byExercise(session.entries).map((entries) => (
                      <div key={entries[0]?.exercise} className="flex justify-between gap-3">
                        <span className="min-w-0 break-words">{entries[0]?.name}</span>
                        <span className="shrink-0 text-right text-fg-2 tabular max-md:max-w-[60%]">
                          {broken.has(entries[0]?.exercise as string) ? (
                            <span className="font-semibold text-rope-to">↑ recorde </span>
                          ) : null}
                          {setsLabel(entries)}
                        </span>
                      </div>
                    ))}
                    {session.notes ? (
                      <p className="m-0 break-words whitespace-pre-wrap text-fg-2">{session.notes}</p>
                    ) : null}
                    <Button
                      variant="text"
                      size="sm"
                      className="-mb-2 -ml-3.5 self-start text-danger-soft!"
                      onClick={() => remove(session)}
                    >
                      Apagar treino
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          Cada treino que você terminar aparece aqui, com as cargas.
        </p>
      )}
      {history.length > shown ? (
        <Button
          variant="text"
          size="sm"
          className="-mb-2 -ml-3.5 self-start"
          onClick={() => setShown(shown + MORE)}
        >
          Ver mais {Math.min(MORE, history.length - shown)}
          <span className="sr-only"> treinos</span>
        </Button>
      ) : null}
    </Pane>
  )
}

/** Séries de um treino juntas por exercício, na ordem em que foram feitas. */
function byExercise(entries: Entry[]) {
  const groups = new Map<string, Entry[]>()
  for (const entry of [...entries].sort((a, b) => a.at.localeCompare(b.at)))
    groups.set(entry.exercise, [...(groups.get(entry.exercise) ?? []), entry])
  return [...groups.values()]
}

/** O treino inteiro numa barra pequena: o que não saiu fica só no contorno. */
function Mini({ session }: { session: WorkoutSession }) {
  const plates = platesOf(session)
  const top = topLoad(plates.flatMap(({ sets }) => sets.map((s) => s.kg)))
  return (
    <span
      aria-hidden="true"
      className="relative flex h-[34px] max-w-[44%] min-w-0 shrink-0 items-center gap-1 px-[5px] min-[83.1875rem]:gap-1.5 min-[83.1875rem]:px-2"
    >
      <i className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-collar/80" />
      {plates.map(({ exercise, sets }) => (
        <span
          key={exercise.id}
          className="flex h-full min-w-0 items-center gap-px min-[83.1875rem]:gap-[1.5px]"
        >
          {sets.map(({ n, kg, entry }) => (
            <Plate
              key={n}
              tone={entry ? 'flat' : 'hole'}
              height={plateHeight(kg, top)}
              className="min-w-px shrink basis-[3px] rounded-[2px] min-[83.1875rem]:basis-1"
            />
          ))}
        </span>
      ))}
    </span>
  )
}
