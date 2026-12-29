import { Led } from '@/components/ui'
import { addDays, weekdayName, weekdayOf } from '@/lib/dates'

import { type HabitOverview } from '../hooks'
import { namesOf } from '../labels'
import { askedList, asksOn, onWeekday, weekTally } from '../logic'

/** O placar do dia: quantos já foram, em letreiro, e o que ainda falta. */
export function Score({ overview, day }: { overview: HabitOverview; day: string }) {
  const { habits, today, weekStart } = overview
  const asked = askedList(habits, day, today, weekStart)
  const left = asked.filter((h) => !h.done.has(day))
  const done = asked.length - left.length
  const score = `${done}/${asked.length}`
  const tomorrow = addDays(today, 1)

  let quiet: string
  let strong: string
  if (day !== today) {
    quiet = day === addDays(today, -1) ? 'ontem' : `${onWeekday(weekdayOf(day))}, ${Number(day.slice(8))}`
    strong = !asked.length
      ? 'Nenhum hábito pedia nada'
      : left.length
        ? `Faltou marcar ${namesOf(left)}`
        : 'Tudo marcado neste dia'
  } else if (left.length) {
    quiet = done === 1 ? 'feito hoje' : 'feitos hoje'
    strong = `${left.length === 1 ? 'Falta' : 'Faltam'} ${left.length > 3 ? left.length : namesOf(left)}`
  } else {
    const next = habits.filter((h) => asksOn(h, tomorrow, today, weekStart))
    quiet = next.length ? `amanhã pede ${namesOf(next)}` : 'amanhã é livre'
    strong = asked.length ? 'Dia completo' : 'Hoje nenhum hábito pede nada'
  }
  const small = (
    <span key="menor" className="line-clamp-2 text-fg-2">
      {quiet}
    </span>
  )
  const big = (
    <strong key="maior" className="line-clamp-2 font-semibold text-fg-1">
      {strong}
    </strong>
  )

  return (
    <div className="flex min-h-[50px] items-center gap-3.5 px-1 md:min-h-[62px] md:gap-5 md:px-0">
      {asked.length ? (
        <Led text={score} className={score.length > 3 ? 'h-[34px] md:h-[58px]' : 'h-[46px] md:h-[58px]'} />
      ) : null}
      <p className="m-0 min-w-0 flex-1 text-[16.5px] leading-[1.3] tracking-[-0.02em] md:text-[18px]">
        {asked.length ? (
          <span className="sr-only">
            {done} de {asked.length}{' '}
          </span>
        ) : null}
        {/* O que já se resolveu vem na frente; o que falta, depois de quantos foram. */}
        {day === today && !left.length ? [big, small] : [small, big]}
      </p>
      <Tally overview={overview} />
    </div>
  )
}

/** "17 nesta semana, 1 a menos que na passada, até sexta". No celular não cabe. */
function Tally({ overview: { habits, today, weekStart } }: { overview: HabitOverview }) {
  const { now, before } = weekTally(habits, today, weekStart)
  const until = `até ${weekdayName(today).toLocaleLowerCase('pt-BR')}`
  const gap = now - before
  return (
    <p className="m-0 hidden shrink-0 text-right text-[15px] text-fg-1 md:block">
      <b className="mr-1 font-display text-[22px] font-semibold tracking-[-0.03em] tabular">{now}</b> nesta
      semana
      <span className="block text-[13px] text-fg-3">
        {!before
          ? until
          : gap === 0
            ? `igual à passada, ${until}`
            : `${Math.abs(gap)} a ${gap > 0 ? 'mais' : 'menos'} que na passada, ${until}`}
      </span>
    </p>
  )
}
