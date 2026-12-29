import { type ReactNode, useState } from 'react'

import { FormSheet, Input, Segmented, Select } from '@/components/ui'
import { ReminderNotice } from '@/features/reminders'

import { type Finance, type FinanceActions } from '../hooks'
import { addMonths, dayNumber, dueIn, invoiceDue, invoiceMonth, monthOf } from '../months'
import { type Account, type Bill, type Category } from '../types'
import { DaySelect, MoneyInput, RemindSelect } from './fields'
import { brDay, MONEY_ERROR, moneyText, readMoney } from './labels'
import { ICON_OPTIONS } from './category-icons'
import { CategoryIcon } from './parts'

type Props<T> = { row?: T; finance: Finance; actions: FinanceActions; onClose: () => void }

/** Só o que mudou vai para a fila: assim duas edições em campos diferentes se juntam. */
function changed<T extends object>(row: T, fields: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => value !== row[key as keyof T]),
  ) as Partial<T>
}

const REPEATS = [
  [1, 'Todo mês'],
  [0, 'Uma vez só'],
  [2, 'A cada 2 meses'],
  [3, 'A cada 3 meses'],
  [6, 'A cada 6 meses'],
  [12, 'Todo ano'],
] as const

/** Conta a pagar ou entrada que se repete. */
export function BillForm({ row, finance, actions, onClose }: Props<Bill>) {
  const { today, now, timeZone } = finance
  const [kind, setKind] = useState<Bill['kind']>(row?.kind ?? 'out')
  const [name, setName] = useState(row?.name ?? '')
  const [amount, setAmount] = useState(moneyText(row?.amount_cents ?? null))
  const [start, setStart] = useState(row?.starts_on ?? today)
  const [every, setEvery] = useState(row?.every_months ?? 1)
  const [end, setEnd] = useState(row?.ends_on ?? '')
  const [remind, setRemind] = useState(row ? row.remind_days : 1)
  const [tried, setTried] = useState(false)
  const income = kind === 'in'
  const cents = readMoney(amount)
  const endsEarly = every > 0 && end !== '' && end < start
  const valid = name.trim() && cents && start && !endsEarly

  function submit() {
    setTried(true)
    if (!name.trim() || !cents || !start || endsEarly) return
    const fields = {
      name: name.trim(),
      amount_cents: cents,
      starts_on: start,
      every_months: every,
      ends_on: every > 0 && end ? end : null,
      remind_days: income ? null : remind,
    }
    if (row) {
      const patch = changed(row, fields)
      if (Object.keys(patch).length && !actions.changeBill(row.id, patch)) return
    } else actions.createBill({ id: crypto.randomUUID(), kind, ...fields })
    onClose()
  }

  // O próximo vencimento a partir de hoje, para o aviso dizer se ainda dá tempo.
  const bill = { starts_on: start || today, every_months: every, ends_on: end || null }
  const next =
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      .map((n) => dueIn(bill, addMonths(monthOf(today), n)))
      .find((due) => due && due >= today) ?? bill.starts_on

  return (
    <FormSheet
      title={row ? (income ? 'Editar entrada' : 'Editar conta') : 'Nova conta'}
      submit={row ? 'Salvar' : income ? 'Criar entrada' : 'Criar conta'}
      onSubmit={submit}
      onClose={onClose}
      onDelete={
        row
          ? () => {
              actions.removeBill(row)
              onClose()
            }
          : undefined
      }
    >
      {row ? null : (
        <Segmented
          aria-label="Tipo"
          className="self-start"
          options={[
            { value: 'out', label: 'A pagar' },
            { value: 'in', label: 'A receber' },
          ]}
          value={kind}
          onChange={setKind}
        />
      )}
      <Input
        label="Nome"
        placeholder={income ? 'Salário' : 'Aluguel'}
        value={name}
        maxLength={80}
        error={tried && !name.trim() ? 'Dê um nome à conta.' : undefined}
        onChange={(e) => setName(e.target.value)}
      />
      <MoneyInput
        label="Valor"
        value={amount}
        error={tried && !cents ? MONEY_ERROR : undefined}
        hint={every > 0 ? 'Se varia, ponha a média. Dá para ajustar em cada mês.' : undefined}
        onChange={(e) => setAmount(e.target.value)}
      />
      <Input
        label={income ? 'Primeiro recebimento' : 'Primeiro vencimento'}
        type="date"
        value={start}
        error={tried && !start ? 'Escolha o dia.' : undefined}
        hint={
          every > 0 && start && dayNumber(start) > 28 ? 'Em mês mais curto, vale o último dia.' : undefined
        }
        onChange={(e) => setStart(e.target.value)}
      />
      <Select label="Repete" value={every} onChange={(e) => setEvery(Number(e.target.value))}>
        {REPEATS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {every > 0 ? (
        <Input
          label="Até quando (opcional)"
          type="date"
          value={end}
          min={start}
          error={endsEarly ? 'O fim vem antes do começo.' : undefined}
          onChange={(e) => setEnd(e.target.value)}
        />
      ) : null}
      {income ? null : <RemindSelect value={remind} onChange={setRemind} />}
      {!income && remind !== null && valid ? (
        <ReminderNotice
          when={{ day: next }}
          before={[remind * 1440]}
          repeats={every > 0}
          {...{ timeZone, now }}
        />
      ) : null}
      {row ? <Note>Apagar tira a conta dos próximos meses. O que já foi pago continua.</Note> : null}
    </FormSheet>
  )
}

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-caption text-fg-3">{children}</p>
)

export function CategoryForm({ row, finance, actions, onClose }: Props<Category>) {
  const [name, setName] = useState(row?.name ?? '')
  const [icon, setIcon] = useState(row?.icon ?? 'outros')
  const [limit, setLimit] = useState(moneyText(row?.limit_cents ?? null))
  const [tried, setTried] = useState(false)
  const cents = readMoney(limit)
  const badLimit = limit.trim() !== '' && !cents

  function submit() {
    setTried(true)
    if (!name.trim() || badLimit) return
    const fields = { name: name.trim(), icon, limit_cents: cents }
    if (row) {
      const patch = changed(row, fields)
      if (Object.keys(patch).length && !actions.changeCategory(row.id, patch)) return
    } else {
      const position = Math.max(0, ...finance.data.categories.map((c) => c.position)) + 1
      actions.createCategory({ id: crypto.randomUUID(), position, ...fields })
    }
    onClose()
  }

  return (
    <FormSheet
      title={row ? 'Editar categoria' : 'Nova categoria'}
      submit={row ? 'Salvar' : 'Criar categoria'}
      onSubmit={submit}
      onClose={onClose}
      onDelete={
        row
          ? () => {
              actions.removeCategory(row)
              onClose()
            }
          : undefined
      }
    >
      <Input
        label="Nome"
        placeholder="Mercado"
        value={name}
        maxLength={40}
        error={tried && !name.trim() ? 'Dê um nome à categoria.' : undefined}
        onChange={(e) => setName(e.target.value)}
      />
      <MoneyInput
        label="Limite por mês (opcional)"
        value={limit}
        error={tried && badLimit ? MONEY_ERROR : undefined}
        hint="O app avisa quando o ritmo aponta que vai passar, antes de passar."
        onChange={(e) => setLimit(e.target.value)}
      />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-caption text-fg-2">Ícone</legend>
        <div className="flex flex-wrap gap-2">
          {ICON_OPTIONS.map((option) => (
            <label key={option.value} className="relative cursor-pointer">
              <input
                type="radio"
                name="icone"
                value={option.value}
                aria-label={option.label}
                checked={icon === option.value}
                onChange={() => setIcon(option.value)}
                className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
              />
              <CategoryIcon
                icon={option.value}
                className="size-11 border border-transparent peer-checked:border-accent peer-checked:bg-accent/25 peer-focus-visible:shadow-focus"
              />
            </label>
          ))}
        </div>
      </fieldset>
      {row ? (
        <Note>Apagar não muda os meses que passaram: os lançamentos continuam com o nome dela.</Note>
      ) : null}
    </FormSheet>
  )
}

export function CardForm({ row, finance, actions, onClose }: Props<Account>) {
  const { today, now, timeZone } = finance
  const [name, setName] = useState(row?.name ?? '')
  const [closing, setClosing] = useState(row?.closing_day ?? null)
  const [due, setDue] = useState(row?.due_day ?? null)
  const [limit, setLimit] = useState(moneyText(row?.limit_cents ?? null))
  const [remind, setRemind] = useState(row ? row.remind_days : 2)
  const [tried, setTried] = useState(false)
  const cents = readMoney(limit)
  const badLimit = limit.trim() !== '' && !cents

  function submit() {
    setTried(true)
    if (!name.trim() || !closing || !due || badLimit) return
    const fields = {
      name: name.trim(),
      closing_day: closing,
      due_day: due,
      limit_cents: cents,
      remind_days: remind,
    }
    if (row) {
      const patch = changed(row, fields)
      if (Object.keys(patch).length && !actions.changeAccount(row.id, patch)) return
    } else actions.createAccount({ id: crypto.randomUUID(), kind: 'card', ...fields })
    onClose()
  }

  const days = closing && due ? { closing_day: closing, due_day: due } : null
  const invoice = days ? invoiceMonth(today, days) : null
  const nextDue = days
    ? [0, 1].map((n) => invoiceDue(addMonths(monthOf(today), n), days)).find((d) => d >= today)
    : null

  return (
    <FormSheet
      title={row ? 'Editar cartão' : 'Novo cartão'}
      submit={row ? 'Salvar' : 'Cadastrar cartão'}
      onSubmit={submit}
      onClose={onClose}
      onDelete={
        row
          ? () => {
              actions.removeAccount(row)
              onClose()
            }
          : undefined
      }
    >
      <Input
        label="Nome"
        placeholder="Nubank"
        value={name}
        maxLength={60}
        hint="Só um nome para você reconhecer. O número do cartão não é pedido."
        error={tried && !name.trim() ? 'Dê um nome ao cartão.' : undefined}
        onChange={(e) => setName(e.target.value)}
      />
      <CardDays {...{ closing, due, setClosing, setDue, tried }} />
      {days && invoice ? (
        <p role="status" className="m-0 text-caption text-fg-2">
          Uma compra de hoje entra na fatura que vence em {brDay(invoiceDue(invoice, days))}.
        </p>
      ) : null}
      <MoneyInput
        label="Limite (opcional)"
        value={limit}
        error={tried && badLimit ? MONEY_ERROR : undefined}
        onChange={(e) => setLimit(e.target.value)}
      />
      <RemindSelect value={remind} onChange={setRemind} />
      {remind !== null && nextDue ? (
        <ReminderNotice when={{ day: nextDue }} before={[remind * 1440]} repeats {...{ timeZone, now }} />
      ) : null}
      {row ? (
        <Note>Mudar os dias vale para as próximas compras. As já lançadas ficam na fatura em que estão.</Note>
      ) : null}
    </FormSheet>
  )
}

export function CardDays({
  closing,
  due,
  setClosing,
  setDue,
  tried,
}: {
  closing: number | null
  due: number | null
  setClosing: (day: number) => void
  setDue: (day: number) => void
  tried: boolean
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-3">
        <DaySelect label="A fatura fecha" value={closing} onChange={setClosing} />
        <DaySelect label="E vence" value={due} onChange={setDue} />
      </div>
      {tried && (!closing || !due) ? (
        <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
          ! Escolha os dois dias. Eles estão no app do banco ou na própria fatura.
        </p>
      ) : null}
    </div>
  )
}
