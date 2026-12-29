import { type ReactNode } from 'react'

import { Led, useCountUp } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type DayPlan } from '../days'
import { type MoneyFormat } from '../hooks'
import { type MonthView } from '../logic'
import { round, wholeDown } from '../money'
import { monthName } from '../months'
import { TextButton } from './parts'

const Warn = ({ children }: { children: ReactNode }) => (
  <span className="font-semibold text-warning-fg">{children}</span>
)

/** O número grande em letreiro, com o cifrão ao lado. Escondido, vira três zeros apagados. */
export function BigLed({
  cents,
  money,
  off = false,
  cool = false,
  still = false,
  className,
}: {
  cents: number
  money: MoneyFormat
  /** Sem número para mostrar. */
  off?: boolean
  cool?: boolean
  /** Enquanto a pessoa escreve, troca na hora; depois de lançar, desliza. */
  still?: boolean
  className: string
}) {
  const value = useCountUp(Math.max(0, wholeDown(cents)), still ? 0 : 600)
  const dark = off || money.hidden
  return (
    <span aria-hidden="true" className="flex max-w-full items-end gap-3">
      <span
        className={cn(
          'pb-px font-display text-[19px] leading-none font-semibold',
          cool ? 'text-led-cool' : 'text-lume',
        )}
      >
        R$
      </span>
      <Led
        text={dark ? '000' : round(value)}
        tone={cool ? 'cool' : 'lume'}
        className={cn('min-w-0 shrink!', dark && 'opacity-25', className)}
      />
    </span>
  )
}

/** Quanto dá para gastar hoje; em outro mês, como ele fechou ou quanto cada dia terá. */
export function Score({
  view,
  plan,
  money,
  shown,
  onIncome,
}: {
  view: MonthView
  plan: DayPlan
  money: MoneyFormat
  /** O que restaria para hoje com o que está sendo escrito. */
  shown: number | null
  onIncome: () => void
}) {
  const { phase, free, income, closes, pace, daily } = view
  const { days, today, left, next, share, runsOut } = plan
  const name = monthName(view.month)
  const now = phase === 'now'
  const over = now && left <= -50
  const blank = income === 0 && !view.entries.length
  const none = now ? income === 0 : phase === 'past' ? blank : false
  const number = now ? (shown ?? left) : phase === 'past' ? Math.abs(free) : share

  const lines = (): [ReactNode, ReactNode, ReactNode?] => {
    if (now) {
      if (none)
        return [
          `Nada entrou em ${name} ainda`,
          'Diga quanto entra para saber quanto dá por dia',
          <TextButton key="entrada" className="-my-2" onClick={onIncome}>
            Lançar entrada
          </TextButton>,
        ]
      const rhythm =
        free < 0 ? (
          <Warn>! O mês já passou do que entrou.</Warn>
        ) : runsOut ? (
          <Warn>! No seu ritmo, acaba dia {runsOut}.</Warn>
        ) : pace !== null ? (
          `No seu ritmo, o mês fecha com ${money.round(closes)}.`
        ) : (
          'O seu ritmo aparece com uma semana de lançamentos.'
        )
      const until = free < 0 ? `Faltam ${money.round(free)}` : `Livre até dia ${days}: ${money.round(free)}`
      if (!over) return ['dá para gastar hoje', until, rhythm]
      return [
        <>
          Hoje passou <Warn>{money.round(left)}</Warn>
        </>,
        today === days
          ? `É o último dia de ${name}`
          : next > 0
            ? `Amanhã dá para gastar ${money.round(wholeDown(next))}`
            : until,
        rhythm,
      ]
    }
    if (phase === 'past')
      return blank
        ? [`Nada lançado em ${name}`, 'Importe um extrato ou lance com a data']
        : [
            `${free < 0 ? 'faltaram' : 'sobraram'} em ${name}`,
            `Entraram ${money.round(income)}, saíram ${money.round(income - free)}`,
            `Foram ${money.round(daily / days)} por dia no dia a dia.`,
          ]
    return [
      `por dia em ${name}`,
      free < 0 ? `Já faltam ${money.round(free)}` : `Livre até aqui: ${money.round(free)}`,
      'Já com as contas e as parcelas do cartão.',
    ]
  }
  const [top, strong, small] = lines()

  return (
    <div className="flex min-w-0 items-center gap-x-6 gap-y-3 max-md:flex-col max-md:items-start">
      <BigLed
        cents={number}
        money={money}
        off={none}
        cool={!now}
        still={shown !== null}
        className="h-[52px] md:h-[58px]"
      />
      <p className="m-0 min-w-0 text-[17px] leading-[1.35] tracking-[-0.015em] text-fg-2 md:text-[18px]">
        {none ? null : <span className="sr-only">{money.round(Math.max(0, wholeDown(number)))} </span>}
        {top}
        <strong className="block font-semibold text-fg-1">{strong}</strong>
        {small ? <span className="mt-[3px] block text-[13.5px] tracking-normal">{small}</span> : null}
      </p>
    </div>
  )
}
