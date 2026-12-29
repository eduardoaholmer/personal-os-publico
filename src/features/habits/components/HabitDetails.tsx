import { type CSSProperties } from 'react'

import { Button, IconClose, IconPause, IconPlay } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, shortDate } from '@/lib/dates'
import { describeFrequency } from '@/lib/frequency'

import { type HabitOverview, type HabitView, useHabitMutations } from '../hooks'
import { listOf, SPOKEN, WEEKDAY_LONG, WEEKDAY_SHORT } from '../labels'
import {
  dayState,
  firstDay,
  openPause,
  pausedOn,
  streakOf,
  streakText,
  streakUnit,
  unitWord,
  weekdayPattern,
  weekdayRates,
} from '../logic'
import { habitMap, type MapDay } from '../rope'

const CELL: Record<MapDay['state'], string> = {
  done: 'rope-flat',
  missed: 'bg-agenda-bar/14',
  open: 'bg-agenda-bar/14',
  paused: 'inset-ring inset-ring-violet-soft/40',
  off: 'bg-agenda-bar/5',
  before: 'bg-agenda-bar/5',
  future: 'bg-agenda-bar/5',
}

const monthOf = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

/** A sequência em palavras e o que falta para a maior. */
function story(habit: HabitView, today: string, weekStart: number): [string, string] {
  const { current, best, bestOn, unit } = streakOf(habit, today, weekStart)
  const paused = pausedOn(habit.pauses, today)
  const title = paused
    ? current
      ? `Em pausa com ${current} ${unitWord(current, unit)}`
      : 'Em pausa'
    : current
      ? `${current} ${streakUnit(current, unit)}`
      : streakText(habit, today, weekStart)
  if (!best || !bestOn) return [title, 'O primeiro dia começa a corda.']
  if (current === best) {
    if (best === 1) return [title, 'A corda começou.']
    const whole = !habitHasGap(habit, today)
    return [title, whole ? 'Nenhuma falha desde o começo.' : 'É a sua maior sequência até agora.']
  }
  const left = best - current
  return [
    title,
    current
      ? `${left === 1 ? 'Falta' : 'Faltam'} ${left} para igualar a maior, de ${best}, em ${monthOf(bestOn)}.`
      : `A maior foi de ${best} ${unitWord(best, unit)}, em ${monthOf(bestOn)}.`,
  ]
}

function habitHasGap(habit: HabitView, today: string) {
  for (let day = firstDay(habit); day < today; day = addDays(day, 1))
    if (dayState(habit, day, today) === 'missed') return true
  return false
}

/** O hábito escolhido: a sequência, os dias em meses, o dia que mais escapa, a pausa e a edição. */
export function HabitDetails({
  habit,
  overview,
  weeks,
  onEdit,
  onClose,
}: {
  habit: HabitView
  overview: HabitOverview
  /** Colunas do mapa. */
  weeks: number
  onEdit: () => void
  /** Só no celular, onde os detalhes abrem por cima da lista. */
  onClose?: () => void
}) {
  const { today, weekStart } = overview
  const { setPaused } = useHabitMutations(today)
  const [title, rest] = story(habit, today, weekStart)
  const pause = openPause(habit.pauses)
  const facts = [
    describeFrequency(habit.frequency),
    habit.source === 'workouts' ? 'marca com um treino' : '',
    habit.remind_at ? `lembrete às ${habit.remind_at}` : '',
  ].filter(Boolean)

  return (
    <>
      <div className="flex min-h-6 items-baseline gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="m-0 min-w-0 font-display text-[18px] leading-[1.3] font-semibold break-words md:text-widget">
            {habit.name}
          </h2>
          <span className="text-[13px] text-fg-3">{facts.join(', ')}</span>
        </div>
        <Button variant="text" size="sm" className="-my-3 -mr-3.5 self-start text-[14px]!" onClick={onEdit}>
          Editar <span className="sr-only">{habit.name}</span>
        </Button>
        {onClose ? (
          <Button
            variant="text"
            size="sm"
            className="-my-3 -mr-3 ml-2 size-11 self-start px-0! text-fg-1!"
            aria-label="Fechar"
            onClick={onClose}
          >
            <IconClose />
          </Button>
        ) : null}
      </div>
      <div>
        <h3 className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[24px]">
          {title}
        </h3>
        <p className="m-0 mt-1 text-[14.5px] leading-normal text-fg-2">{rest}</p>
      </div>
      <Months habit={habit} overview={overview} weeks={weeks} />
      <div className="mt-auto flex items-center gap-3.5">
        <Button
          variant="outline"
          size="sm"
          className="px-4! text-[14px]!"
          onClick={() => setPaused(habit, !pause)}
        >
          {pause ? <IconPlay size={16} /> : <IconPause size={16} />}
          {pause ? 'Retomar' : 'Pausar'}
        </Button>
        <span className="min-w-0 flex-1 text-[13px] leading-normal text-fg-2">
          {!pause
            ? 'Férias ou doença: a sequência espera.'
            : pause.from > today
              ? 'Pausa a partir de amanhã.'
              : `Desde ${shortDate(pause.from, Number(today.slice(0, 4)))}. A corda continua de onde parou.`}
        </span>
      </div>
    </>
  )
}

/** Uma linha por dia da semana, uma coluna por semana, e ao lado quantas vezes aquele dia foi feito. */
function Months({
  habit,
  overview: { today, weekStart },
  weeks,
}: {
  habit: HabitView
  overview: HabitOverview
  weeks: number
}) {
  const map = habitMap(habit, today, weekStart, weeks)
  const { rates, weeks: rated } = weekdayRates(habit, today, weekStart)
  const pattern = weekdayPattern(habit, rates)
  const worst = pattern?.kind === 'worst' ? pattern.weekdays[0] : undefined
  const year = Number(today.slice(0, 4))
  const missed = Array.from({ length: 30 }, (_, i) => addDays(today, i - 30)).filter(
    (day) => dayState(habit, day, today) === 'missed',
  )
  const columns = {
    gridTemplateColumns: `32px repeat(${weeks}, minmax(0, 1fr))`,
  } as CSSProperties

  // O mês escrito na primeira semana que termina nele, se houver espaço até o próximo.
  const ends = (map[6] ?? []).map(({ day }) => day.slice(0, 7))
  const months = ends.flatMap((month, i) => {
    if (month === ends[i - 1]) return []
    const next = ends.findIndex((m, k) => k > i && m !== month)
    const span = (next < 0 ? weeks : next) - i
    return span > 2 ? [{ month, i, span }] : []
  })

  return (
    <>
      <div className="flex flex-col gap-[3px]">
        <div
          aria-hidden="true"
          className="mb-[3px] grid gap-[3px] pr-[60px] text-[12.5px] text-fg-3 md:pr-[128px] min-[73.75rem]:max-[83.18rem]:pr-[112px]"
          style={columns}
        >
          {months.map(({ month, i, span }) => (
            <span key={month} className="row-start-1" style={{ gridColumn: `${i + 2} / span ${span}` }}>
              {shortDate(`${month}-01`, Number(month.slice(0, 4))).slice(2)}
            </span>
          ))}
        </div>
        <ul aria-label="Por dia da semana" className="m-0 flex list-none flex-col gap-[3px] p-0">
          {rates.map(({ weekday, done, total }, row) => {
            const low = weekday === worst
            return (
              <li key={weekday} className="flex items-center">
                <span className="grid min-w-0 flex-1 items-center gap-[3px]" style={columns}>
                  <span className={cn('text-[12.5px]', low ? 'font-semibold text-fg-1' : 'text-fg-3')}>
                    {WEEKDAY_SHORT[weekday]}{' '}
                  </span>
                  {map[row]?.map(({ day, state, glow }) => (
                    <i
                      key={day}
                      aria-hidden="true"
                      title={state === 'before' ? undefined : `${shortDate(day, year)}: ${SPOKEN[state]}`}
                      className={cn(
                        'block h-4 rounded-[4px] md:h-[15px]',
                        CELL[state],
                        day === today && 'ring-[1.5px] ring-lume',
                      )}
                      style={{ '--b': `${Math.round(glow * 100)}%` } as CSSProperties}
                    />
                  ))}
                </span>
                <span
                  aria-hidden="true"
                  className="ml-[15px] hidden h-[7px] w-14 shrink-0 overflow-hidden rounded-full bg-agenda-bar/12 md:block min-[73.75rem]:max-[83.18rem]:w-10"
                >
                  <i
                    className={cn('block h-full rounded-full', low ? 'bg-fg-1' : 'bg-agenda-bar/62')}
                    style={{ width: total ? `${(done / total) * 100}%` : 0 }}
                  />
                </span>
                <span
                  className={cn(
                    'w-[60px] shrink-0 text-right text-[12.5px] whitespace-nowrap tabular md:w-[57px]',
                    low ? 'font-semibold text-fg-1' : 'text-fg-2',
                  )}
                >
                  {total ? `${done} de ${total}` : ''}
                </span>
              </li>
            )
          })}
        </ul>
        {missed.length ? (
          <p className="sr-only">
            Nos últimos 30 dias, faltou: {listOf(missed.map((day) => shortDate(day, year)))}.
          </p>
        ) : null}
      </div>
      {pattern ? (
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          <b className="font-semibold text-fg-1">
            {pattern.kind === 'even'
              ? 'Nenhum dia da semana pesa mais'
              : pattern.kind === 'usual'
                ? `Costuma ser ${listOf(pattern.weekdays.map((d) => WEEKDAY_LONG[d] as string))}`
                : `${capital(WEEKDAY_LONG[pattern.weekdays[0] as number] as string)} é quando mais escapa`}
          </b>{' '}
          nas últimas {rated} semanas
        </p>
      ) : null}
    </>
  )
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
