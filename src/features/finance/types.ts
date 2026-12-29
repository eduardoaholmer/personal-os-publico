type Row = { id: string; user_id: string; deleted_at: string | null; created_at: string; updated_at: string }

/** Conta de banco ou cartão. Só o cartão tem fechamento, vencimento, limite e aviso. */
export type Account = Row & {
  kind: 'bank' | 'card'
  name: string
  closing_day: number | null
  due_day: number | null
  limit_cents: number | null
  remind_days: number | null
}

export type Category = Row & { name: string; icon: string; limit_cents: number | null; position: number }

/** Conta a pagar ou entrada esperada. `starts_on` é o primeiro vencimento. */
export type Bill = Row & {
  kind: 'out' | 'in'
  name: string
  amount_cents: number
  starts_on: string
  /** 0 = uma vez só. */
  every_months: number
  ends_on: string | null
  remind_days: number | null
}

export type EntryKind = 'out' | 'in' | 'payment' | 'transfer'

export type Entry = Row & {
  kind: EntryKind
  amount_cents: number
  description: string
  day: string
  /** O mês em que conta (dia 1): no cartão, o da fatura. */
  month: string
  account_id: string | null
  category_id: string | null
  bill_id: string | null
  pays_card_id: string | null
  installment: number | null
  installments: number | null
  group_id: string | null
  import_id: string | null
  import_key: string | null
}

/** Tudo de Finanças. Contas, categorias e contas a pagar apagadas vêm junto: dão nome ao que passou. */
export type FinanceData = { accounts: Account[]; categories: Category[]; bills: Bill[]; entries: Entry[] }
