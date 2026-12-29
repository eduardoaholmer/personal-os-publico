import { type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

import { Button, IconCheck, IconPlay, Led, Pane, Skeleton } from '@/components/ui'
import { GoogleBanner } from '@/features/calendar'
import { isOut, type MealOverview } from '@/features/food'
import { type HabitOverview } from '@/features/habits'
import { hours, nextLesson, type StudyOverview, useStartStudy } from '@/features/studies'
import { useTaskMutations } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { localTime } from '@/lib/dates'
import { clockText } from '@/lib/duration'

import { hourText, kickerOf, momentOf } from '../day'
import { count, listText } from '../labels'
import { type DashboardData } from '../useDashboardData'
import { type Day, type DayFocus, type DayItem } from '../useDay'
import { DayRuler } from './DayRuler'
import { BlockError, Dot } from './parts'
import { Ring } from './Ring'

const LINK =
  'inline-flex min-h-[46px] items-center justify-center rounded-full px-[18px] text-[14px] font-medium text-fg-1 no-underline glass hover:border-line-strong focus-visible:shadow-focus'

type Props = {
  day: Day
  data: DashboardData
  habits: HabitOverview
  meals: MealOverview
  studies: StudyOverview
  /** Os módulos já responderam ou demoraram demais: o dia aparece com o que chegou. */
  settled: boolean
}

/** O que precisa da pessoa agora, quanto do dia já foi e o dia inteiro numa régua. Não se esconde. */
export function NowPane({ settled, ...props }: Props) {
  const { day } = props
  const pending = day.isPending || !settled
  return (
    <Pane
      aria-label="Agora"
      aria-busy={pending}
      className="gap-[18px] md:gap-6 md:p-6 xl:px-7 xl:pt-7 xl:pb-6"
    >
      {pending ? (
        <NowSkeleton />
      ) : day.isError ? (
        <BlockError what="o seu dia" onRetry={day.refetch} />
      ) : (
        <Now {...props} />
      )}
    </Pane>
  )
}

function Now({ day, data, habits, meals, studies }: Omit<Props, 'settled'>) {
  const navigate = useNavigate()
  const { focus, items, now, allDay } = day
  const done = data.doneToday.length + habits.doneToday
  const total = data.focus.length + data.doneToday.length + habits.asked.length
  const ahead = items.filter((item) => momentOf(item, now) === 'ahead').length
  const led = focus ? clockText(focus.minutes) : String(Number(day.today.slice(8)))

  function open({ source }: DayItem) {
    if (source.from === 'calendar') day.openCalendar(source.item)
    else void navigate(mealPath(source.slot))
  }

  return (
    <>
      <GoogleBanner google={day.google} timeZone={day.timeZone} />
      <div className="flex flex-wrap items-center gap-4 md:flex-nowrap md:gap-6 xl:gap-[30px]">
        <Led
          text={led}
          className={led.length > 4 ? 'h-[52px] md:h-[62px] xl:h-[80px]' : 'h-[68px] md:h-[76px] xl:h-[96px]'}
        />
        <div className="order-3 flex min-w-0 basis-full flex-col gap-1.5 md:order-none md:flex-1 md:basis-0">
          {focus ? (
            <Focused focus={focus} day={day} meals={meals} studies={studies} onOpen={open} />
          ) : (
            <Clear day={day} data={data} habits={habits} studies={studies} />
          )}
        </div>
        {total ? <Ring done={done} total={total} className="max-md:ml-auto" /> : null}
      </div>
      <div className="flex flex-col gap-3.5 border-t border-divider pt-4 md:pt-[18px]">
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 shrink-0 font-display text-widget">Seu dia</h2>
          {items.length ? (
            <span className="shrink-0 text-[13px] text-fg-3 max-md:sr-only">
              {ahead ? `ainda ${count(ahead, 'coisa', 'coisas')} com hora` : 'nada mais com hora'}
            </span>
          ) : null}
          {allDay.length ? (
            <Link
              to="/agenda"
              className="hit-area ml-auto min-w-0 truncate rounded-item text-[13px] text-fg-2 no-underline hover:text-fg-1 hover:underline focus-visible:shadow-focus"
            >
              Dia todo: {allDay.slice(0, 2).join(', ')}
              {allDay.length > 2 ? ` e mais ${allDay.length - 2}` : ''}
            </Link>
          ) : null}
        </div>
        <DayRuler items={items} now={now} onOpen={open} />
      </div>
      {day.details}
    </>
  )
}

const mealPath = (slot: { day: string; meal: { id: string } }) =>
  `/alimentacao?refeicao=${slot.day}_${slot.meal.id}`

const Title = ({ children }: { children: string }) => (
  <p
    className={cn(
      'm-0 line-clamp-3 pb-[0.1em] font-display leading-[1.08] font-semibold tracking-[-0.035em] text-balance break-words',
      children.length > 60 ? 'text-[20px] md:text-[24px]' : 'text-[26px] md:text-[30px] xl:text-[34px]',
    )}
  >
    {children}
  </p>
)

const Actions = ({ children }: { children: ReactNode }) => (
  <div className="mt-2.5 flex flex-wrap gap-2.5 max-md:*:flex-1">{children}</div>
)

function Focused({
  focus,
  day,
  meals,
  studies,
  onOpen,
}: {
  focus: DayFocus
  day: Day
  meals: MealOverview
  studies: StudyOverview
  onOpen: (item: DayItem) => void
}) {
  const { item } = focus
  const range =
    item.kind === 'event' || item.kind === 'google'
      ? `${hourText(item.start)} às ${hourText(item.end)}`
      : hourText(item.start)
  return (
    <>
      <p className={cn('m-0 text-[15px]', focus.state === 'ahead' ? 'text-fg-2' : 'font-medium text-lume')}>
        {kickerOf(focus)}
      </p>
      <Title>{item.title}</Title>
      <p className="m-0 flex items-center gap-2 text-[14.5px] text-fg-2">
        {item.dot ? <Dot className={item.dot} /> : null}
        <span className="min-w-0 truncate">{[item.place, range].filter(Boolean).join(' · ')}</span>
      </p>
      <FocusActions focus={focus} day={day} meals={meals} studies={studies} onOpen={() => onOpen(item)} />
    </>
  )
}

/** A ação principal muda com o que é: concluir a tarefa, marcar a refeição, começar a aula. */
function FocusActions({
  focus: { item, state },
  day,
  meals,
  studies,
  onOpen,
}: {
  focus: DayFocus
  day: Day
  meals: MealOverview
  studies: StudyOverview
  onOpen: () => void
}) {
  const navigate = useNavigate()
  const tasks = useTaskMutations()
  const startStudy = useStartStudy()
  const { source, course } = item
  const open = (
    <Button variant="glass" onClick={onOpen}>
      Abrir
    </Button>
  )

  if (source.from === 'food') {
    const { slot } = source
    if (isOut(slot)) return <Actions>{open}</Actions>
    return (
      <Actions>
        {state === 'ahead' ? (
          <Button variant="glass" onClick={onOpen}>
            Ver o prato
          </Button>
        ) : (
          <>
            <Button disabled={!meals.canMark} onClick={() => meals.eat(slot)}>
              <IconCheck size={16} />
              Comi
            </Button>
            {open}
          </>
        )}
      </Actions>
    )
  }
  if (source.item.kind === 'google')
    return (
      <Actions>
        <a href={source.item.google.htmlLink} target="_blank" rel="noreferrer" className={LINK}>
          Abrir no Google Agenda
        </a>
      </Actions>
    )
  if (source.item.kind === 'task') {
    const { task } = source.item
    return (
      <Actions>
        <Button onClick={() => tasks.complete(task, day.timeZone)}>
          <IconCheck size={16} />
          Concluir
        </Button>
        {open}
      </Actions>
    )
  }
  if (!course) return <Actions>{open}</Actions>
  return (
    <Actions>
      <Button
        onClick={() =>
          studies.running ? void navigate('/estudos/andamento') : startStudy(course, nextLesson(course))
        }
      >
        <IconPlay size={16} />
        {studies.running ? 'Voltar para a aula' : 'Estudar agora'}
      </Button>
      {open}
    </Actions>
  )
}

/** Nada mais com hora: o que ainda está aberto ou o resumo do dia feito. */
function Clear({ day, data, habits, studies }: Omit<Props, 'meals' | 'settled'>) {
  const openHabits = habits.asked.length - habits.doneToday
  const left = listText(
    [
      data.focus.length ? count(data.focus.length, 'tarefa', 'tarefas') : '',
      openHabits ? count(openHabits, 'hábito', 'hábitos') : '',
    ].filter(Boolean),
  )
  if (left)
    return (
      <>
        <Title>{day.items.length ? 'Nada mais com hora hoje.' : 'Nada com hora hoje.'}</Title>
        <p className="m-0 text-[14.5px] text-fg-2">Ainda em aberto: {left}.</p>
      </>
    )

  const did = listText(
    [
      data.doneToday.length ? count(data.doneToday.length, 'tarefa', 'tarefas') : '',
      habits.doneToday ? count(habits.doneToday, 'hábito', 'hábitos') : '',
      studies.studiedToday >= 60_000 ? `${hours(studies.studiedToday)} de estudo` : '',
    ].filter(Boolean),
  )
  const { tomorrow } = day
  const starts = tomorrow
    ? `Amanhã começa às ${localTime(new Date(tomorrow.startsAt), day.timeZone).replace(/^0/, '')}, com ${tomorrow.title}.`
    : ''
  return (
    <>
      <Title>{did ? 'Tudo feito por hoje.' : 'Nada marcado para hoje.'}</Title>
      <p className="m-0 text-[14.5px] text-fg-2">
        {[did ? `${did}.` : 'Nenhuma tarefa, hábito ou compromisso.', starts].filter(Boolean).join(' ')}
      </p>
      <Actions>
        {did ? (
          <Link to={`/agenda?dia=${day.tomorrowDay}`} className={LINK}>
            Ver amanhã
          </Link>
        ) : (
          <Link to="/agenda?novo=1" className={LINK}>
            Novo evento
          </Link>
        )}
      </Actions>
    </>
  )
}

const NowSkeleton = () => (
  <>
    <div className="flex flex-wrap items-center gap-4 md:flex-nowrap md:gap-6">
      <Skeleton className="h-[68px] w-[170px] rounded-card md:h-[76px] xl:h-[96px] xl:w-[230px]" />
      <div className="order-3 flex basis-full flex-col gap-3 md:order-none md:flex-1 md:basis-0">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-4/5 max-w-[380px]" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="size-[88px] rounded-full! max-md:ml-auto md:size-[112px] xl:size-[132px]" />
    </div>
    <Skeleton className="h-[92px] rounded-card" />
  </>
)
