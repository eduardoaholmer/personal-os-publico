import { type Account, type Bill, type Category, type Entry, type FinanceData } from './types'

/** Registros completos para os testes: cada um diz só o que importa. */

const STAMPS = {
  user_id: 'u1',
  deleted_at: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}
let count = 0
const id = (prefix: string) => `${prefix}${++count}`

export const card = (patch: Partial<Account> = {}): Account => ({
  ...STAMPS,
  id: 'cartao',
  kind: 'card',
  name: 'Roxinho',
  closing_day: 19,
  due_day: 26,
  limit_cents: 500_000,
  remind_days: null,
  ...patch,
})
export const bank = (patch: Partial<Account> = {}): Account =>
  card({
    id: 'conta',
    kind: 'bank',
    name: 'Conta',
    closing_day: null,
    due_day: null,
    limit_cents: null,
    ...patch,
  })
export const category = (patch: Partial<Category> & { id: string }): Category => ({
  ...STAMPS,
  name: patch.id.charAt(0).toUpperCase() + patch.id.slice(1),
  icon: patch.id,
  limit_cents: null,
  position: 1,
  ...patch,
})
export const bill = (patch: Partial<Bill> = {}): Bill => ({
  ...STAMPS,
  id: id('b'),
  kind: 'out',
  name: 'Internet',
  amount_cents: 11_990,
  starts_on: '2026-01-23',
  every_months: 1,
  ends_on: null,
  remind_days: null,
  ...patch,
})
export const entry = (patch: Partial<Entry> = {}): Entry => {
  const day = patch.day ?? '2026-12-10'
  return {
    ...STAMPS,
    id: id('l'),
    kind: 'out',
    amount_cents: 1000,
    description: 'Gasto',
    day,
    month: `${day.slice(0, 7)}-01`,
    account_id: null,
    category_id: null,
    bill_id: null,
    pays_card_id: null,
    installment: null,
    installments: null,
    group_id: null,
    import_id: null,
    import_key: null,
    ...patch,
  }
}
export const finance = (patch: Partial<FinanceData> = {}): FinanceData => ({
  accounts: [],
  categories: [],
  bills: [],
  entries: [],
  ...patch,
})
