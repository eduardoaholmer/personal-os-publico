import { Button, Gauge, IconCheck, Led, Pane, useCountUp } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Studies } from '../hooks'
import { hours, hoursClock, missing, weekdayLong, weekdayShort } from '../labels'
import { type Week } from '../logic'
import { Head } from './parts'

const HOUR = 3_600_000

/** Marcas do medidor: em terços ou na metade, quando dão horas redondas. */
function marksOf(goal: number): Array<[number, string]> {
  const parts = goal % (3 * HOUR) === 0 ? 3 : goal % (2 * HOUR) === 0 ? 2 : 1
  return Array.from({ length: parts + 1 }, (_, i) => [i / parts, i ? hours((goal * i) / parts) : '0h'])
}

/** Quanto já foi, quanto está marcado e se a semana fecha na meta. */
export function WeekPane({ studies, onGoal }: { studies: Studies; onGoal: () => void }) {
  const { week, goalMs, filtered, today } = studies
  const shown = useCountUp(week.studied, 1300)
  return (
    <Pane aria-label="Esta semana" className="xl:col-span-5">
      <Head title="Esta semana">
        {goalMs ? (
          <button
            type="button"
            onClick={onGoal}
            className="hit-area ml-auto cursor-pointer rounded-item border-0 bg-transparent p-0 text-[13px] text-fg-3 underline decoration-line-strong underline-offset-4 hover:text-fg-1 focus-visible:shadow-focus"
          >
            meta de {hours(goalMs)}
            {filtered ? ' em todos os espaços' : ''}
          </button>
        ) : null}
      </Head>
      {goalMs ? (
        <>
          <Gauge
            value={shown / goalMs}
            planned={week.closing / goalMs}
            marks={marksOf(goalMs)}
            label={`${hours(week.studied)} de ${hours(goalMs)} estudadas nesta semana`}
            className="mx-auto w-full max-w-[340px] md:max-w-[400px]"
          >
            <Led text={hoursClock(shown)} className="h-[52px]" />
          </Gauge>
          <Verdict week={week} goal={goalMs} />
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-3 text-center">
          <Led text={hoursClock(shown)} label={hours(week.studied)} className="h-[60px]" />
          <p className="m-0 text-[14.5px] text-balance text-fg-2">
            {week.studied ? 'estudadas nesta semana.' : 'Ainda sem estudo nesta semana.'}
            {week.ahead ? (
              <>
                {' '}
                Com os blocos marcados, ela fecha em <Strong>{hours(week.closing)}</Strong>.
              </>
            ) : null}
          </p>
          <Button variant="glass" onClick={onGoal}>
            Definir meta da semana
          </Button>
        </div>
      )}
      {week.days.some((day) => day.studied || day.planned) ? <Days week={week} today={today} /> : null}
    </Pane>
  )
}

const Strong = ({ children }: { children: string }) => (
  <strong className="font-semibold text-fg-1">{children}</strong>
)

function Verdict({ week, goal }: { week: Week; goal: number }) {
  const { studied, ahead, closing } = week
  const left = missing(goal - closing)
  return (
    <p className="m-0 text-center text-[14.5px] leading-normal text-balance text-fg-2">
      {ahead ? (
        <>
          Com os blocos marcados, a semana fecha em <Strong>{hours(closing)}</Strong>.
          <br />
        </>
      ) : null}
      {closing >= goal ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-success">
          <IconCheck size={14} />
          {studied >= goal ? 'Meta batida' : 'Bate a meta'}
        </span>
      ) : (
        <>
          {left.verb} <Strong>{left.time}</Strong> para a meta
          {ahead ? '.' : ' e nenhum bloco marcado.'}
        </>
      )}
    </p>
  )
}

/** Um dia por barra: cheio é o que foi estudado, contorno é o que estava ou está marcado. */
function Days({ week, today }: { week: Week; today: string }) {
  const top = Math.max(HOUR, ...week.days.flatMap((d) => [d.studied, d.planned]))
  const height = (ms: number) => ({ height: `${Math.max(8, (ms / top) * 100)}%` })
  return (
    <div className="mt-auto flex flex-col gap-2.5">
      <ul className="m-0 grid list-none grid-cols-7 items-end gap-2 p-0">
        {week.days.map(({ day, studied, planned }) => {
          const now = day === today
          const text =
            [studied && `${hours(studied)} estudadas`, planned && `${hours(planned)} marcadas`]
              .filter(Boolean)
              .join(', ') || 'livre'
          return (
            <li
              key={day}
              title={`${now ? 'hoje' : weekdayLong(day)}: ${text}`}
              className={cn(
                'flex flex-col items-center gap-1.5 text-[12px]',
                now ? 'font-semibold text-lume' : 'text-fg-3',
              )}
            >
              <span aria-hidden="true" className="relative flex h-16 w-full max-w-[34px] items-end">
                {planned > studied ? (
                  <span
                    style={height(planned)}
                    className="absolute inset-x-0 bottom-0 rounded-tag bg-planned-dim inset-ring-[1.5px] inset-ring-planned"
                  />
                ) : null}
                {studied ? (
                  <span
                    style={height(studied)}
                    className="absolute inset-x-0 bottom-0 rounded-tag transition-[height] duration-(--dur-layout) ease-glass step-up"
                  />
                ) : null}
              </span>
              {now ? 'Hoje' : weekdayShort(day)}
              <span className="sr-only">: {text}</span>
            </li>
          )
        })}
      </ul>
      <p aria-hidden="true" className="m-0 text-center text-[12.5px] text-fg-3">
        cheio: estudado · contorno: marcado
      </p>
    </div>
  )
}
