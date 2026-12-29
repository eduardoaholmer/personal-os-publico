import { type ReactNode } from 'react'

import { type Foresight } from '../foresee'
import { type Finance, type MoneyFormat } from '../hooks'
import { type MonthView } from '../logic'
import { wholeDown } from '../money'
import { monthName, monthOf } from '../months'
import { type Phrase } from '../phrase'
import { dayText } from './labels'
import { TextButton } from './parts'

const B = ({ children }: { children: ReactNode }) => (
  <strong className="font-semibold text-fg-1">{children}</strong>
)
const Warn = ({ children }: { children: ReactNode }) => (
  <span className="font-semibold text-warning-fg">{children}</span>
)

/** O que a frase vai fazer com o mês, dito antes de a pessoa confirmar. */
export function Reading({
  phrase,
  seen,
  finance,
  view,
  money,
  onCard,
}: {
  phrase: Phrase
  seen: Foresight | null
  finance: Finance
  view: Pick<MonthView, 'income' | 'month'> | null
  money: MoneyFormat
  onCard: () => void
}) {
  const { data, today, ready } = finance
  const { cents, kind, day, category, card, installments, monthly } = phrase
  if (!cents)
    return (
      <span className="text-fg-3">Escreva o que foi e quanto. O dia é hoje, se você não disser outro.</span>
    )

  const what = (
    <>
      <B>{phrase.description || (kind === 'in' ? 'Entrada' : 'Gasto')}</B>, {money.full(cents)}
    </>
  )
  const known = data.accounts.some((a) => a.id === card?.id)
  // Pediu cartão e não dá para usar um: diz o que vai acontecer no lugar.
  const noCard =
    card && !known && !monthly ? (
      ready ? (
        <>
          {' '}
          Nenhum cartão cadastrado: conta no dia a dia{installments ? ', à vista' : ''}.{' '}
          <TextButton className="-my-3 text-[13px]!" onClick={onCard}>
            Cadastrar cartão
          </TextButton>
        </>
      ) : (
        ' Sem internet não dá para ver os seus cartões: vai como gasto do dia.'
      )
    ) : null
  if (!seen || !view) {
    return (
      <>
        {what}
        {day === today ? '' : `, ${dayText(day, today)}`}. Fica na fila e vai quando a conexão voltar.{noCard}
      </>
    )
  }

  const { to, month, times, each, left, next } = seen
  const rest = money.round(Math.max(0, wholeDown(left)))
  const share = money.round(wholeDown(next))
  const blank = view.income === 0
  if (to === 'income')
    return (
      <>
        {what} entrando{monthly ? ` todo dia ${monthly.day}` : ''}.{' '}
        {month === view.month ? (
          <>
            Cada dia passa a ter <B>{share}</B>.
          </>
        ) : (
          `Conta em ${monthName(month)}.`
        )}
      </>
    )
  if (to === 'bill')
    return (
      <>
        {what} todo dia {monthly?.day}, nas contas.
        {blank ? null : (
          <>
            {' '}
            Cada dia fica com <B>{share}</B>.
          </>
        )}
      </>
    )

  const name = data.categories.find((c) => c.id === category?.id)?.name
  const lead = (
    <>
      {what}
      {name ? `, em ${name}` : kind === 'in' ? '' : ', sem categoria'}
    </>
  )
  if (to === 'card')
    return (
      <>
        {lead}. {kind === 'in' ? 'Desconta da' : 'Vai na'} fatura de {monthName(month)}
        {times > 1 ? `, em ${times} vezes de ${money.full(each)}` : ''}.{' '}
        {month !== view.month ? (
          'Hoje não muda.'
        ) : blank ? null : (
          <>
            Hoje fica com <B>{rest}</B>.
          </>
        )}
      </>
    )
  if (to === 'month')
    return (
      <>
        {lead}. Conta em {monthName(monthOf(day))}.{noCard}
      </>
    )
  if (blank)
    return (
      <>
        {lead}
        {to === 'day' ? `, ${dayText(day, today)}` : ''}. Falta dizer quanto entra no mês.{noCard}
      </>
    )
  if (to === 'day')
    return (
      <>
        {lead}, {dayText(day, today)}. Hoje fica com <B>{rest}</B>.{noCard}
      </>
    )
  return left > -50 ? (
    <>
      {lead}. Sobram <B>{rest}</B> para hoje.{noCard}
    </>
  ) : (
    <>
      {lead}. <Warn>! Passa {money.round(left)} de hoje.</Warn> Os outros dias ficam com <B>{share}</B>.
      {noCard}
    </>
  )
}
