import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { toast } from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import { localDateKey } from '@/lib/dates'
import { hasPending } from '@/lib/sync/outbox'
import { useOnline } from '@/lib/sync/useOnline'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  type AccountPatch,
  accountsKey,
  type BillPatch,
  billsKey,
  categoriesKey,
  type CategoryPatch,
  entriesKey,
  type EntryPatch,
  fetchAccounts,
  fetchBills,
  fetchCategories,
  fetchEntries,
  importStatement,
  insertAccount,
  insertBill,
  insertCategory,
  insertEntry,
  type NewAccount,
  newAccountRow,
  type NewBill,
  newBillRow,
  type NewCategory,
  newCategoryRow,
  type NewEntry,
  newEntryRow,
  patchAccount,
  patchBill,
  patchCategory,
  patchEntry,
  startFinance,
  undoImport,
} from './api'
import { dayPlan } from './days'
import { alive, type Due, monthView, split } from './logic'
import { type ImportedEntry, type ImportLink } from './match'
import { plain, round } from './money'
import { addMonths, dayIn, invoiceMonth, monthName, monthOf } from './months'
import { type Phrase, readPhrase } from './phrase'
import { useHiddenValues } from './store'
import { type Account, type Bill, type Category, type Entry, type FinanceData } from './types'

/** Valores prontos para a tela, ou "•••" quando a pessoa escondeu. */
export function useMoney() {
  const hidden = useHiddenValues((s) => s.hidden)
  return useMemo(() => {
    const show = (text: string) => (hidden ? '•••' : text)
    return {
      hidden,
      /** "R$ 1.234,56" */
      full: (cents: number) => `R$\u00a0${show(plain(cents))}`,
      /** "R$ 1.235" */
      round: (cents: number) => `R$\u00a0${show(round(cents))}`,
      /** "1.234,56" */
      plain: (cents: number) => show(plain(cents)),
    }
  }, [hidden])
}
export type MoneyFormat = ReturnType<typeof useMoney>

export function useFinance() {
  const timeZone = useTimeZone()
  const now = useNow()
  const online = useOnline()
  const today = localDateKey(now, timeZone)
  const accounts = useQuery({ queryKey: accountsKey, queryFn: fetchAccounts })
  const categories = useQuery({ queryKey: categoriesKey, queryFn: fetchCategories })
  const bills = useQuery({ queryKey: billsKey, queryFn: fetchBills })
  const entries = useQuery({ queryKey: entriesKey, queryFn: fetchEntries })
  const queries = [accounts, categories, bills, entries]

  const data = useMemo(
    (): FinanceData => ({
      accounts: accounts.data ?? [],
      categories: categories.data ?? [],
      bills: bills.data ?? [],
      entries: entries.data ?? [],
    }),
    [accounts.data, bills.data, categories.data, entries.data],
  )
  const ready = queries.every((q) => q.data)
  return {
    data,
    today,
    now,
    timeZone,
    online,
    ready,
    isError: queries.some((q) => q.isError && !q.data),
    refetch: () => {
      for (const query of queries) void query.refetch()
    },
  }
}
export type Finance = ReturnType<typeof useFinance>

/**
 * Mudar o que já existe pede internet: o valor antigo teria de ficar guardado no aparelho.
 * Criar funciona sempre, e o que ainda está na fila daqui também pode mudar.
 */
function canChange(table: string, id: string) {
  if (navigator.onLine || hasPending(table, id)) return true
  toast({ message: 'Precisa de internet para mudar isto', detail: 'Lançar funciona sem ela' })
  return false
}

/** O que um lançamento criou: para a tela mostrar as moedas caindo no lugar certo. */
export type Launched = { ids: string[]; month: string; categoryId: string | null; cardId: string | null }

/** O que a pessoa contou na primeira vez: o que entra e o que sai todo mês. */
export type Beginning = { kind: Bill['kind']; name: string; cents: number; day: string }

export function useFinanceActions(finance: Finance) {
  const { today, data } = finance
  const money = useMoney()
  const queryClient = useQueryClient()
  const accounts = useRows<Account, NewAccount, AccountPatch>({
    key: accountsKey,
    toRow: newAccountRow,
    insert: insertAccount,
    patch: patchAccount,
  })
  const categories = useRows<Category, NewCategory, CategoryPatch>({
    key: categoriesKey,
    toRow: newCategoryRow,
    insert: insertCategory,
    patch: patchCategory,
  })
  const bills = useRows<Bill, NewBill, BillPatch>({
    key: billsKey,
    toRow: newBillRow,
    insert: insertBill,
    patch: patchBill,
  })
  const entries = useRows<Entry, NewEntry, EntryPatch>({
    key: entriesKey,
    toRow: newEntryRow,
    insert: insertEntry,
    patch: patchEntry,
  })

  const change =
    <P>(table: string, mutate: (vars: { id: string; patch: P }) => void) =>
    (id: string, patch: P) => {
      if (!canChange(table, id)) return false
      mutate({ id, patch })
      return true
    }
  const changeAccount = change('finance_accounts', accounts.update.mutate)
  const changeCategory = change('finance_categories', categories.update.mutate)
  const changeBill = change('finance_bills', bills.update.mutate)
  const changeEntry = change('finance_entries', entries.update.mutate)

  const gone = () => ({ deleted_at: new Date().toISOString() })
  const removeEntries = (list: Entry[]) => {
    if (!list.every((e) => canChange('finance_entries', e.id))) return false
    for (const e of list) entries.update.mutate({ id: e.id, patch: gone() })
    return true
  }
  const restoreEntries = (ids: string[]) => {
    for (const id of ids) changeEntry(id, { deleted_at: null })
  }

  /** Lança o que a frase diz. Devolve o que nasceu, ou nulo se faltou o valor. */
  function launch(
    phrase: Phrase,
    choice: { categoryId: string | null; cardId: string | null },
  ): Launched | null {
    const { cents, kind, day, installments, monthly } = phrase
    const description = phrase.description || (kind === 'in' ? 'Entrada' : 'Gasto')
    if (!cents) return null

    const ids: string[] = []
    const create = (entry: Omit<NewEntry, 'id'>) => {
      const id = crypto.randomUUID()
      ids.push(id)
      entries.create.mutate({ id, ...entry })
    }
    let billId: string | null = null
    if (monthly) {
      billId = crypto.randomUUID()
      const starts_on = !monthly.asked || day > today ? day : dayIn(monthOf(today), monthly.day)
      bills.create.mutate({
        id: billId,
        kind,
        name: description,
        amount_cents: cents,
        starts_on,
        every_months: 1,
        ends_on: null,
        remind_days: kind === 'out' ? 1 : null,
      })
    }
    const card = data.accounts.find((a) => a.id === choice.cardId && a.kind === 'card')
    const base = { kind, description, day, account_id: card?.id ?? null, category_id: choice.categoryId }
    const first = card ? invoiceMonth(day, card) : monthOf(day)
    // "Todo dia 23" só agenda; "todo mês" quer dizer que já aconteceu e vai se repetir.
    if (monthly) {
      if (!monthly.asked)
        create({ ...base, amount_cents: cents, month: first, category_id: null, bill_id: billId })
    } else if (card && installments && kind === 'out') {
      const group = crypto.randomUUID()
      split(cents, installments).forEach((part, i) =>
        create({
          ...base,
          amount_cents: part,
          month: addMonths(first, i),
          installment: i + 1,
          installments,
          group_id: group,
        }),
      )
    } else create({ ...base, amount_cents: cents, month: first })

    toast({
      message: monthly
        ? 'Conta criada'
        : card
          ? `Lançado na fatura de ${monthName(first)}`
          : kind === 'in'
            ? 'Entrada lançada'
            : 'Lançado',
      detail: `${description} · ${money.full(cents)}`,
      tone: 'success',
      actions: [
        {
          label: 'Desfazer',
          onClick: () => {
            for (const id of ids) changeEntry(id, gone())
            if (billId) changeBill(billId, gone())
          },
        },
      ],
    })
    return { ids, month: first, categoryId: monthly ? null : choice.categoryId, cardId: card?.id ?? null }
  }

  /** Marca uma conta, fatura ou entrada do mês. O valor nasce igual ao esperado e dá para ajustar. */
  function settle(due: Due, month: string, adjust: (entryId: string) => void) {
    const id = crypto.randomUUID()
    const invoice = due.kind === 'invoice'
    entries.create.mutate({
      id,
      kind: invoice ? 'payment' : due.kind === 'income' ? 'in' : 'out',
      amount_cents: due.cents,
      description: due.name,
      day: today,
      month,
      account_id: null,
      category_id: null,
      bill_id: invoice ? null : due.id,
      pays_card_id: invoice ? due.id : null,
    })
    toast({
      message: `${due.name}: ${due.kind === 'income' ? 'recebido' : 'pago'}`,
      detail: money.full(due.cents),
      tone: 'success',
      actions: [
        { label: 'Ajustar valor', onClick: () => adjust(id) },
        { label: 'Desfazer', onClick: () => changeEntry(id, gone()) },
      ],
    })
  }

  /** Desmarcar apaga o que o botão criou; o que veio do extrato só deixa de responder pela conta. */
  function unsettle(due: Due) {
    if (!due.paidBy.every((e) => canChange('finance_entries', e.id))) return
    const undo: Array<() => void> = []
    for (const entry of due.paidBy) {
      const { id, bill_id, pays_card_id } = entry
      if (entry.import_key) {
        entries.update.mutate({ id, patch: { bill_id: null, pays_card_id: null } })
        undo.push(() => changeEntry(id, { bill_id, pays_card_id }))
      } else {
        entries.update.mutate({ id, patch: gone() })
        undo.push(() => changeEntry(id, { deleted_at: null }))
      }
    }
    toast({
      message: `${due.name} voltou para em aberto`,
      actions: [{ label: 'Desfazer', onClick: () => undo.forEach((run) => run()) }],
    })
  }

  function removeEntry(list: Entry[]) {
    if (!removeEntries(list)) return
    const [first] = list
    toast({
      message: list.length > 1 ? `${list.length} parcelas apagadas` : 'Lançamento apagado',
      detail: first?.description,
      actions: [{ label: 'Desfazer', onClick: () => restoreEntries(list.map((e) => e.id)) }],
    })
  }

  function removeNamed(
    message: string,
    row: { id: string; name: string },
    run: (id: string, patch: { deleted_at: string | null }) => boolean,
  ) {
    if (!run(row.id, gone())) return
    toast({
      message,
      detail: row.name,
      actions: [{ label: 'Desfazer', onClick: () => void run(row.id, { deleted_at: null }) }],
    })
  }

  /** Cria as categorias e, se a pessoa contou, o que entra e o que sai todo mês. */
  const start = useMutation({
    mutationFn: async (told: Beginning[]) => {
      await startFinance()
      return told
    },
    onSuccess: async (told) => {
      for (const { kind, name, cents, day } of told) {
        const id = crypto.randomUUID()
        bills.create.mutate({
          id,
          kind,
          name,
          amount_cents: cents,
          starts_on: day,
          every_months: 1,
          ends_on: null,
          remind_days: kind === 'out' ? 1 : null,
        })
        // O que caiu antes de hoje já aconteceu: sem isto, a primeira tela seria só atraso.
        if (day < today)
          entries.create.mutate({
            id: crypto.randomUUID(),
            kind,
            amount_cents: cents,
            description: name,
            day,
            month: monthOf(day),
            account_id: null,
            category_id: null,
            bill_id: id,
          })
      }
      if (told.length)
        toast({
          message: 'Pronto. Agora é só lançar os gastos',
          detail: told.some((b) => b.kind === 'out' && b.day < today)
            ? 'As contas que já venceram ficaram como pagas'
            : undefined,
          tone: 'success',
        })
      await queryClient.invalidateQueries({ queryKey: categoriesKey })
    },
  })

  const importing = useMutation({
    mutationFn: async (vars: {
      account: NewAccount | null
      entries: ImportedEntry[]
      links: ImportLink[]
    }) => {
      const id = crypto.randomUUID()
      await importStatement(id, vars.account, vars.entries, vars.links)
      return id
    },
    onSuccess: async (id, vars) => {
      await Promise.all(
        [accountsKey, entriesKey].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
      const seen = vars.entries.filter((e) => e.import_key).length
      toast({
        message: `${seen} ${seen === 1 ? 'lançamento importado' : 'lançamentos importados'}`,
        tone: 'success',
        duration: 12_000,
        actions: [
          {
            label: 'Desfazer',
            onClick: () =>
              void undoImport(id)
                .then(() => queryClient.invalidateQueries({ queryKey: entriesKey }))
                .catch(() =>
                  toast({ message: 'Não deu para desfazer', detail: 'Confira a conexão e tente de novo' }),
                ),
          },
        ],
      })
    },
  })

  return {
    money,
    launch,
    settle,
    unsettle,
    createAccount: accounts.create.mutate,
    changeAccount,
    removeAccount: (row: Account) => removeNamed('Cartão apagado', row, changeAccount),
    createCategory: categories.create.mutate,
    changeCategory,
    removeCategory: (row: Category) => removeNamed('Categoria apagada', row, changeCategory),
    createBill: bills.create.mutate,
    changeBill,
    removeBill: (row: Bill) => removeNamed('Conta apagada', row, changeBill),
    changeEntry,
    removeEntry,
    start,
    importing,
  }
}
export type FinanceActions = ReturnType<typeof useFinanceActions>

/** Tudo o que a tela do mês precisa. */
export function useMonth(finance: Finance, month: string) {
  const { data, today } = finance
  return useMemo(() => {
    const view = monthView(data, month, today)
    return { view, plan: dayPlan(view, today) }
  }, [data, month, today])
}

export const activeCards = (data: FinanceData) => alive(data.accounts).filter((a) => a.kind === 'card')

/** O que a frase quer dizer, com as categorias, os cartões e o histórico da pessoa. */
export function usePhrase(text: string, { data, today }: Finance): Phrase {
  return useMemo(
    () =>
      readPhrase(text, {
        today,
        categories: alive(data.categories),
        cards: activeCards(data),
        history: data.entries,
      }),
    [text, data, today],
  )
}
