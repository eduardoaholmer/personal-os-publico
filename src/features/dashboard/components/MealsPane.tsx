import { Link, useNavigate } from 'react-router'

import { Button, Gauge, IconCheck, useCountUp } from '@/components/ui'
import { isOut, type MealOverview, mealTime, type Slot, whole } from '@/features/food'
import { cn } from '@/lib/cn'

import { Block, BlockError, RowsSkeleton } from './parts'

/** As calorias que faltam para a meta e a próxima refeição. Sem meta, as refeições de hoje. */
export function MealsPane({ meals }: { meals: MealOverview }) {
  const { energy, next, isPending, isError, refetch } = meals
  return (
    <Block title="Alimentação" link={{ to: '/alimentacao', label: 'Ver plano' }}>
      {isError ? (
        <BlockError what="a alimentação" onRetry={refetch} />
      ) : isPending ? (
        <RowsSkeleton label="Carregando a alimentação" />
      ) : (
        <>
          {energy ? <Energy {...energy} /> : <Today meals={meals} />}
          {next ? <NextMeal next={next} meals={meals} /> : null}
        </>
      )}
    </Block>
  )
}

function Energy({ eaten, closes, goal }: { eaten: number; closes: number; goal: number }) {
  const shown = useCountUp(eaten, 1100)
  const left = goal - eaten
  const plan = closes > eaten ? `; com o resto do plano, ${whole(closes)}` : ''
  return (
    <Gauge
      value={shown / goal}
      planned={closes / goal}
      marks={[
        [0, '0'],
        [1, whole(goal)],
      ]}
      label={`${whole(eaten)} de ${whole(goal)} calorias hoje${plan}`}
      className="mx-auto w-full max-w-[330px]"
    >
      <span className="font-display text-[42px] leading-none font-semibold tracking-[-0.03em] tabular">
        {whole(Math.abs(goal - shown))}
      </span>
      <span className="text-[13px] text-fg-2">{left >= 0 ? 'kcal até a meta' : 'kcal acima da meta'}</span>
    </Gauge>
  )
}

function Today({ meals: { today } }: { meals: MealOverview }) {
  const planned = today.filter((slot) => slot.entry)
  if (!planned.length)
    return <p className="m-auto py-5 text-center text-[14.5px] text-fg-2">Nenhuma refeição planejada hoje.</p>
  return (
    <ul className="m-0 flex flex-1 list-none flex-col p-0">
      {planned.map((slot) => {
        const done = slot.status === 'done'
        return (
          <li
            key={slot.meal.id}
            className="flex items-baseline justify-between gap-3 border-t border-divider py-2.5 text-[13.5px] first:border-t-0"
          >
            <span className={cn('min-w-0 break-words', done && 'text-fg-3')}>{slot.name}</span>
            <span className="shrink-0 text-fg-3">
              {done ? <span className="text-success">✓ </span> : null}
              {slot.meal.name}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function NextMeal({ next, meals }: { next: Slot; meals: MealOverview }) {
  const navigate = useNavigate()
  const { day, canMark, eat, kcalOf } = meals
  const isToday = next.day === day
  const about = [
    `${next.meal.name}${isToday ? '' : ' de amanhã'}, ${mealTime(next.meal.at_time)}`,
    next.entry ? kcalOf(next) : '',
  ].filter(Boolean)
  const path = `/alimentacao?refeicao=${next.day}_${next.meal.id}`
  return (
    <div className="mt-auto flex items-center gap-3 border-t border-divider pt-3.5">
      <Link
        to={path}
        className="hit-area min-w-0 flex-1 rounded-item text-[14.5px] leading-snug font-medium break-words text-fg-1 no-underline hover:underline focus-visible:shadow-focus"
      >
        {next.name || 'Ainda sem plano'}
        <span className="block text-[13px] font-normal text-fg-3">{about.join(' · ')}</span>
      </Link>
      {next.entry && isToday && !isOut(next) ? (
        <Button size="sm" variant="glass" disabled={!canMark} onClick={() => eat(next)}>
          <IconCheck size={16} />
          Comi
        </Button>
      ) : next.entry ? null : (
        <Button size="sm" variant="glass" onClick={() => void navigate(path)}>
          Planejar
        </Button>
      )}
    </div>
  )
}
