import { useState } from 'react'

import { Button, FormSheet, Input, Segmented, Select } from '@/components/ui'

import { type Finance, type FinanceActions } from '../hooks'
import { choiceOf, choiceValue, readChoice } from '../choices'
import { type Choice } from '../match'
import { addMonths, invoiceDue, invoiceMonth, monthLabel, monthOf } from '../months'
import { type Entry } from '../types'
import { ChoiceOptions, MoneyInput } from './fields'
import { Note } from './forms'
import { brDay, MONEY_ERROR, moneyText, readMoney } from './labels'

type Props = {
  entry: Entry
  finance: Finance
  actions: FinanceActions
  onClose: () => void
  onBill: (id: string) => void
}

/** Ajustar um lançamento. O mesmo campo diz a categoria, a conta que ele paga ou que não conta. */
export function EntryForm({ entry, finance, actions, onClose, onBill }: Props) {
  const { data, today } = finance
  const [income, setIncome] = useState(entry.kind === 'in')
  const [description, setDescription] = useState(entry.description)
  const [amount, setAmount] = useState(moneyText(entry.amount_cents))
  const [day, setDay] = useState(entry.day)
  const [accountId, setAccountId] = useState(entry.account_id)
  const [month, setMonth] = useState(entry.month)
  const [choice, setChoice] = useState<Choice>(() => choiceOf(entry))
  const [asking, setAsking] = useState(false)
  const [tried, setTried] = useState(false)
  const cards = data.accounts.filter((a) => a.kind === 'card')
  const card = cards.find((c) => c.id === accountId)
  const cents = readMoney(amount)
  const group = entry.group_id
    ? data.entries.filter((e) => e.group_id === entry.group_id && !e.deleted_at)
    : [entry]
  const parts = group.length > 1
  const settles = choice.to === 'bill' || choice.to === 'payment'

  /** Dia ou cartão novo muda o mês em que conta. */
  function place(nextDay: string, nextAccount: string | null, nextChoice: Choice) {
    setDay(nextDay)
    setAccountId(nextAccount)
    setChoice(nextChoice)
    if (!nextDay) return
    const on = cards.find((c) => c.id === nextAccount)
    if (nextChoice.to === 'bill' || nextChoice.to === 'payment') setMonth(nextChoice.month)
    else setMonth(on ? invoiceMonth(nextDay, on) : monthOf(nextDay))
  }

  function submit() {
    setTried(true)
    if (!cents || !day || !description.trim()) return
    const kind: Entry['kind'] =
      choice.to === 'payment' ? 'payment' : choice.to === 'transfer' ? 'transfer' : income ? 'in' : 'out'
    const fields: Partial<Entry> = {
      kind,
      description: description.trim(),
      amount_cents: cents,
      day,
      month,
      account_id: accountId,
      // Conta paga no cartão pode ter as duas coisas.
      category_id: choice.to === 'category' ? choice.id : choice.to === 'bill' ? entry.category_id : null,
      bill_id: choice.to === 'bill' ? choice.id : null,
      pays_card_id: choice.to === 'payment' ? choice.cardId : null,
    }
    const patch = Object.fromEntries(Object.entries(fields).filter(([k, v]) => v !== entry[k as keyof Entry]))
    if (Object.keys(patch).length && !actions.changeEntry(entry.id, patch)) return
    // A compra é uma só: nome e categoria valem para todas as parcelas.
    const shared = Object.fromEntries(
      Object.entries(patch).filter(([k]) => k === 'description' || k === 'category_id'),
    )
    if (Object.keys(shared).length)
      for (const other of group) if (other.id !== entry.id) actions.changeEntry(other.id, shared)
    onClose()
  }

  const remove = (list: Entry[]) => {
    actions.removeEntry(list)
    onClose()
  }
  const bill = data.bills.find((b) => b.id === entry.bill_id && !b.deleted_at)
  const outside = data.accounts.filter((a) => a.kind === 'bank' || !a.deleted_at || a.id === accountId)

  return (
    <FormSheet
      title="Editar lançamento"
      submit="Salvar"
      onSubmit={submit}
      onClose={onClose}
      onDelete={asking ? undefined : () => (parts ? setAsking(true) : remove([entry]))}
    >
      {asking ? (
        <div role="alert" className="flex flex-col gap-3 rounded-card border border-line-strong bg-field p-4">
          <p className="m-0 text-ui">Esta compra tem {group.length} parcelas. Apagar o quê?</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" size="sm" onClick={() => remove([entry])}>
              Só esta
            </Button>
            <Button variant="danger" size="sm" onClick={() => remove(group)}>
              Todas as {group.length}
            </Button>
            <Button variant="glass" size="sm" onClick={() => setAsking(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {parts || settles || choice.to === 'transfer' ? null : (
        <Segmented
          aria-label="Tipo"
          className="self-start"
          options={[
            { value: 'out', label: 'Gasto' },
            { value: 'in', label: card ? 'Estorno' : 'Entrada' },
          ]}
          value={income ? 'in' : 'out'}
          onChange={(value) => {
            setIncome(value === 'in')
            if (!card) setChoice({ to: 'none' })
          }}
        />
      )}
      <Input
        label="Nome"
        value={description}
        maxLength={200}
        error={tried && !description.trim() ? 'Dê um nome ao lançamento.' : undefined}
        hint={parts ? 'Nome e categoria mudam em todas as parcelas.' : undefined}
        onChange={(e) => setDescription(e.target.value)}
      />
      <MoneyInput
        label={entry.installment ? `Valor da parcela ${entry.installment} de ${entry.installments}` : 'Valor'}
        value={amount}
        error={tried && !cents ? MONEY_ERROR : undefined}
        onChange={(e) => setAmount(e.target.value)}
      />
      <Select
        label="Para onde vai"
        value={choiceValue(choice)}
        onChange={(e) => {
          const next = readChoice(e.target.value, day || today, { bills: data.bills, cards })
          place(day, accountId, next)
        }}
      >
        <ChoiceOptions
          choice={choice}
          income={income}
          onCard={Boolean(card)}
          categories={data.categories}
          bills={data.bills}
          cards={cards}
        />
      </Select>
      {settles ? (
        <Select
          label="De que mês"
          value={month}
          onChange={(e) => {
            setMonth(e.target.value)
            if (choice.to === 'bill' || choice.to === 'payment')
              setChoice({ ...choice, month: e.target.value })
          }}
        >
          <Months around={monthOf(day || today)} current={month} today={today} />
        </Select>
      ) : null}
      {bill ? (
        <Button variant="text" size="sm" className="-my-2 -ml-3.5 self-start" onClick={() => onBill(bill.id)}>
          Editar a conta {bill.name}
        </Button>
      ) : null}
      {parts ? null : (
        <Input
          label="Dia"
          type="date"
          value={day}
          error={tried && !day ? 'Escolha o dia.' : undefined}
          onChange={(e) => place(e.target.value, accountId, choice)}
        />
      )}
      {parts || settles || choice.to === 'transfer' ? null : (
        <Select
          label={income ? 'Onde entrou' : 'Pago com'}
          value={accountId ?? ''}
          onChange={(e) => {
            const id = e.target.value || null
            const toCard = cards.some((c) => c.id === id)
            place(day, id, income && !toCard ? { to: 'none' } : choice)
          }}
        >
          <option value="">{income ? 'Sem conta definida' : 'Pix, débito ou dinheiro'}</option>
          {outside.map((a) => (
            <option key={a.id} value={a.id}>
              {a.kind === 'card' ? `Cartão ${a.name}` : a.name}
            </option>
          ))}
        </Select>
      )}
      {card && !settles ? (
        <Select label="Fatura" value={month} onChange={(e) => setMonth(e.target.value)}>
          <Months
            around={day ? invoiceMonth(day, card) : month}
            current={month}
            today={today}
            text={(m) => `${monthLabel(m, today)}, vence ${brDay(invoiceDue(m, card))}`}
          />
        </Select>
      ) : null}
      {entry.import_key ? (
        <Note>Veio do extrato. Se você apagar, importar o mesmo período de novo traz de volta.</Note>
      ) : null}
    </FormSheet>
  )
}

function Months({
  around,
  current,
  today,
  text = (m) => monthLabel(m, today),
}: {
  around: string
  current: string
  today: string
  text?: (month: string) => string
}) {
  const months = [...new Set([-1, 0, 1].map((n) => addMonths(around, n)).concat(current))].sort()
  return months.map((m) => (
    <option key={m} value={m}>
      {text(m).charAt(0).toUpperCase() + text(m).slice(1)}
    </option>
  ))
}
