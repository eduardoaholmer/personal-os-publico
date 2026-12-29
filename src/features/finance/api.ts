import { fetchAll } from '@/lib/fetch-all'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'

import { type ImportedEntry, type ImportLink } from './match'
import { type Account, type Bill, type Category, type Entry } from './types'

/** As chaves são os nomes das tabelas: `finance_` é o que as deixa fora do aparelho (lib/sync/sensitive). */
export const accountsKey = ['finance_accounts'] as const
export const categoriesKey = ['finance_categories'] as const
export const billsKey = ['finance_bills'] as const
export const entriesKey = ['finance_entries'] as const

const stamps = () => {
  const now = new Date().toISOString()
  return { user_id: '', deleted_at: null, created_at: now, updated_at: now }
}
const byPosition = (a: Category, b: Category) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at)
const oldestFirst = (a: { created_at: string }, b: { created_at: string }) =>
  a.created_at.localeCompare(b.created_at)

export type AccountFields = Pick<Account, 'name' | 'closing_day' | 'due_day' | 'limit_cents' | 'remind_days'>
export type NewAccount = AccountFields & Pick<Account, 'id' | 'kind'>
export type AccountPatch = Partial<AccountFields & Pick<Account, 'deleted_at'>>

export type CategoryFields = Pick<Category, 'name' | 'icon' | 'limit_cents'>
export type NewCategory = CategoryFields & Pick<Category, 'id' | 'position'>
export type CategoryPatch = Partial<CategoryFields & Pick<Category, 'deleted_at'>>

export type BillFields = Pick<
  Bill,
  'kind' | 'name' | 'amount_cents' | 'starts_on' | 'every_months' | 'ends_on' | 'remind_days'
>
export type NewBill = BillFields & Pick<Bill, 'id'>
export type BillPatch = Partial<BillFields & Pick<Bill, 'deleted_at'>>

export type EntryFields = Pick<
  Entry,
  'kind' | 'amount_cents' | 'description' | 'day' | 'month' | 'account_id' | 'category_id'
>
export type NewEntry = EntryFields &
  Pick<Entry, 'id'> &
  Partial<Pick<Entry, 'bill_id' | 'pays_card_id' | 'installment' | 'installments' | 'group_id'>>
export type EntryPatch = Partial<EntryFields & Pick<Entry, 'bill_id' | 'pays_card_id' | 'deleted_at'>>

/** Os registros completos como o banco os criaria. Servem à tela otimista. */
export const newAccountRow = (account: NewAccount): Account => ({ ...stamps(), ...account })
export const newCategoryRow = (category: NewCategory): Category => ({ ...stamps(), ...category })
export const newBillRow = (bill: NewBill): Bill => ({ ...stamps(), ...bill })
export const newEntryRow = (entry: NewEntry): Entry => ({
  ...stamps(),
  bill_id: null,
  pays_card_id: null,
  installment: null,
  installments: null,
  group_id: null,
  import_id: null,
  import_key: null,
  ...entry,
})

// Contas, categorias e contas a pagar vêm também as apagadas: dão nome e regra aos meses passados.

export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await getSupabase().from('finance_accounts').select('*')
  if (error) throw error
  const rows = await overlay('finance_accounts', data as unknown as Account[], (p) =>
    newAccountRow(p as NewAccount),
  )
  return rows.sort(oldestFirst)
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await getSupabase().from('finance_categories').select('*')
  if (error) throw error
  const rows = await overlay('finance_categories', data as unknown as Category[], (p) =>
    newCategoryRow(p as NewCategory),
  )
  return rows.sort(byPosition)
}

export async function fetchBills(): Promise<Bill[]> {
  const { data, error } = await getSupabase().from('finance_bills').select('*')
  if (error) throw error
  const rows = await overlay('finance_bills', data as unknown as Bill[], (p) => newBillRow(p as NewBill))
  return rows.sort(oldestFirst)
}

/** Todos os lançamentos: o histórico ensina as categorias e reconhece o que já foi importado. */
export async function fetchEntries(): Promise<Entry[]> {
  const data = (await fetchAll<unknown>((from, to) =>
    getSupabase()
      .from('finance_entries')
      .select('*')
      .is('deleted_at', null)
      .order('day', { ascending: false })
      .order('id')
      .range(from, to),
  )) as Entry[]
  const rows = await overlay('finance_entries', data, (p) => newEntryRow(p as NewEntry))
  return rows.filter((e) => !e.deleted_at)
}

export const insertAccount = (account: NewAccount) => queueInsert('finance_accounts', account)
export const patchAccount = (id: string, patch: AccountPatch) => queueUpdate('finance_accounts', id, patch)
export const insertCategory = (category: NewCategory) => queueInsert('finance_categories', category)
export const patchCategory = (id: string, patch: CategoryPatch) =>
  queueUpdate('finance_categories', id, patch)
export const insertBill = (bill: NewBill) => queueInsert('finance_bills', bill)
export const patchBill = (id: string, patch: BillPatch) => queueUpdate('finance_bills', id, patch)
export const insertEntry = (entry: NewEntry) => queueInsert('finance_entries', entry)
export const patchEntry = (id: string, patch: EntryPatch) => queueUpdate('finance_entries', id, patch)

/** Cria as categorias prontas. Só com internet: é o primeiro passo. */
export async function startFinance() {
  const { error } = await getSupabase().rpc('finance_start')
  if (error) throw error
}

/** Grava o extrato de uma vez, fora da fila: são muitas linhas e elas não devem ficar no aparelho. */
export async function importStatement(
  id: string,
  account: NewAccount | null,
  entries: ImportedEntry[],
  links: ImportLink[],
) {
  if (account) {
    // A conta nova precisa existir antes das linhas dela. Repetida (nova tentativa), segue em frente.
    const { error } = await getSupabase().from('finance_accounts').insert(account)
    if (error && error.code !== '23505') throw error
  }
  const { error } = await getSupabase().rpc('finance_import', {
    p_import: id,
    p_entries: entries,
    p_links: links,
  })
  if (error) throw error
}

export async function undoImport(id: string) {
  const { error } = await getSupabase()
    .from('finance_entries')
    .update({ deleted_at: new Date().toISOString() })
    .eq('import_id', id)
  if (error) throw error
}
