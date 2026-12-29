import { Button, Sheet, SlideButton } from '@/components/ui'

import { type Finance, type FinanceActions } from '../hooks'
import { alive, invoice, monthView } from '../logic'
import { dayNumber, invoiceCloses, monthName, monthOf } from '../months'
import { type Account } from '../types'
import { EntryList } from './EntryList'
import { brDay, count } from './labels'
import { Money, SHEET, SheetTop, TextButton } from './parts'

/** A fatura de um mês: quanto, até quando e o que tem dentro. */
export function InvoiceSheet({
  card,
  month,
  several,
  finance,
  actions,
  onOpen,
  onEdit,
  onClose,
}: {
  card: Account
  month: string
  /** Há mais de um cartão: o título diz qual. */
  several: boolean
  finance: Finance
  actions: FinanceActions
  onOpen: (id: string) => void
  onEdit: () => void
  onClose: () => void
}) {
  const { data, today } = finance
  const { money } = actions
  const item = invoice(data, card, month, today)
  const due = monthView(data, month, today).dues.find((d) => d.id === card.id)
  const [paid] = due?.paidBy ?? []
  const entries = alive(data.entries)
    .filter((e) => e.account_id === card.id && e.month === month)
    .sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))
  const title = `Fatura ${several ? `${card.name} ` : ''}de ${monthName(month)}`
  // Fecha neste mês: só o número. Fora dele, a data inteira.
  const at = (day: string) =>
    [month, monthOf(today)].includes(monthOf(day)) ? `dia ${dayNumber(day)}` : `em ${brDay(day)}`

  const text = () => {
    if (paid) return `Paga ${at(paid.day)}.`
    if (item.status === 'later') return 'Só as parcelas que você já comprou.'
    if (item.status === 'open') return `Recebe compras até fechar, ${at(item.closes)}. Vence ${at(item.due)}.`
    return `Fechou ${at(invoiceCloses(month, card))}, ${item.due < today ? 'venceu' : 'vence'} ${at(item.due)}.`
  }
  return (
    <Sheet open low onClose={onClose} label={title}>
      <div className={SHEET}>
        <SheetTop onClose={onClose}>{title}</SheetTop>
        <Money cents={due?.cents ?? item.cents} money={money} />
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {text()} {entries.length ? `${count(entries.length, 'compra', 'compras')}.` : ''}
        </p>
        {due && !paid && item.status === 'closed' ? (
          <SlideButton
            onDone={() => {
              onClose()
              actions.settle(due, month, onOpen)
            }}
          >
            Deslize quando pagar
          </SlideButton>
        ) : null}
        {entries.length ? (
          <EntryList {...{ entries, data, today, month, money, onOpen }} />
        ) : (
          <p className="m-0 text-[14.5px] leading-normal text-fg-2">
            {paid
              ? 'As compras desta fatura não estão aqui. O valor é o do pagamento.'
              : `Nada comprado para ${monthName(month)}.`}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5">
          {due && paid ? (
            <Button
              variant="glass"
              onClick={() => {
                onClose()
                actions.unsettle(due)
              }}
            >
              Desmarcar
            </Button>
          ) : null}
          <TextButton onClick={onEdit}>Editar cartão</TextButton>
        </div>
      </div>
    </Sheet>
  )
}
