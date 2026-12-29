import { useState } from 'react'

import { Button, Sheet, SlideButton } from '@/components/ui'

import { type MoneyFormat } from '../hooks'
import { type Due } from '../logic'
import { dayNumber } from '../months'
import { MoneyInput } from './fields'
import { capital, dueState, MONEY_ERROR, moneyText, readMoney, whenText } from './labels'
import { Money, SHEET, SheetTop } from './parts'

function repeats({ bill, day, kind }: Due) {
  const verb = kind === 'income' ? 'Entra' : 'Vence'
  const n = dayNumber(day)
  if (!bill || bill.every_months === 0) return `${verb} dia ${n}, uma vez só.`
  if (bill.every_months === 1) return `${verb} todo dia ${n}.`
  return `${verb} dia ${n}, ${bill.every_months === 12 ? 'todo ano' : `a cada ${bill.every_months} meses`}.`
}

/** Uma conta ou entrada do mês: pagar deslizando, com o valor certo deste mês. */
export function DueSheet({
  due,
  today,
  money,
  onSettle,
  onUnsettle,
  onEntry,
  onEdit,
  onClose,
}: {
  due: Due
  today: string
  money: MoneyFormat
  onSettle: (due: Due) => void
  onUnsettle: (due: Due) => void
  onEntry: (id: string) => void
  onEdit: () => void
  onClose: () => void
}) {
  const [amount, setAmount] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const income = due.kind === 'income'
  const [paid] = due.paidBy
  const typed = amount === null ? due.cents : readMoney(amount)
  const state = dueState(due, today)

  function settle() {
    setTried(true)
    if (!typed) return
    onClose()
    onSettle({ ...due, cents: typed })
  }
  return (
    <Sheet open low onClose={onClose} label={due.name}>
      <div className={SHEET}>
        <SheetTop onClose={onClose}>{due.name}</SheetTop>
        <Money cents={typed ?? 0} money={money} />
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          {state === 'late' ? (
            <span className="font-semibold text-danger-fg">! {capital(whenText(due, today))}. </span>
          ) : null}
          {repeats(due)}{' '}
          {paid
            ? `${capital(whenText(due, today))}.`
            : income
              ? 'O valor já está somado no que está livre.'
              : 'O valor já está descontado do que está livre.'}
        </p>
        {amount === null ? null : (
          <MoneyInput
            label="Valor deste mês"
            value={amount}
            data-autofocus
            error={tried && !typed ? MONEY_ERROR : undefined}
            hint="Os outros meses ficam como estão."
            onChange={(e) => setAmount(e.target.value)}
          />
        )}
        {paid ? (
          <div className="flex gap-2.5">
            <Button
              variant="glass"
              className="flex-1"
              onClick={() => {
                onClose()
                onUnsettle(due)
              }}
            >
              Desmarcar
            </Button>
            <Button variant="glass" className="flex-1" onClick={() => onEntry(paid.id)}>
              Editar
            </Button>
          </div>
        ) : (
          <>
            <SlideButton onDone={settle}>
              {income ? 'Deslize quando receber' : 'Deslize quando pagar'}
            </SlideButton>
            <div className="flex gap-2.5">
              {amount === null ? (
                <Button
                  variant="glass"
                  className="flex-1"
                  onClick={(e) => {
                    const sheet = e.currentTarget.closest('dialog')
                    setAmount(moneyText(due.cents))
                    requestAnimationFrame(() => sheet?.querySelector<HTMLInputElement>('input')?.select())
                  }}
                >
                  Mudar o valor
                </Button>
              ) : null}
              <Button variant="glass" className="flex-1" onClick={onEdit}>
                Editar
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
