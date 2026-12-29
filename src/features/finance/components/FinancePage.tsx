import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  Button,
  ErrorState,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconEyeOff,
  Pane,
  Skeleton,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

import {
  activeCards,
  type Finance,
  type FinanceActions,
  type Launched,
  useFinance,
  useFinanceActions,
  useMonth,
} from '../hooks'
import { alive, type Due, forgotten, monthView } from '../logic'
import { addMonths, monthName, monthOf } from '../months'
import { type Phrase } from '../phrase'
import { useHiddenValues } from '../store'
import { Bills } from './Bills'
import { Card } from './Card'
import { type Lit } from './cash'
import { dropCoins } from './drop'
import { DueSheet } from './DueSheet'
import { Entries } from './Entries'
import { EntryForm } from './EntryForm'
import { BillForm, CardForm, CategoryForm } from './forms'
import { ImportSheet } from './ImportSheet'
import { InvoiceSheet } from './InvoiceSheet'
import { capital } from './labels'
import { LaunchSheet } from './LaunchSheet'
import { MonthTable } from './MonthTable'
import { OfflineLaunch } from './OfflineLaunch'
import { TextButton } from './parts'
import { SixMonths } from './SixMonths'
import { Spending } from './Spending'
import { SpendSheet } from './SpendSheet'
import { Welcome } from './Welcome'

const PANELS = [
  'lancar',
  'lancamento',
  'vencimento',
  'conta',
  'categoria',
  'gastos',
  'cartao',
  'fatura',
  'importar',
] as const
type Panel = (typeof PANELS)[number]
type OpenPanel = (panel: Panel, value?: string) => void

/** Finanças pessoais: o mês inteiro numa tela. O endereço guarda o mês e o painel aberto, nunca valores. */
export function FinancePage() {
  const finance = useFinance()
  const actions = useFinanceActions(finance)
  const { today, ready, online, isError, data } = finance
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState<Phrase | null>(null)
  const [launched, setLaunched] = useState<Launched | null>(null)
  const asked = params.get('mes') ?? ''
  const month = /^\d{4}-(?:0[1-9]|1[0-2])$/.test(asked) ? `${asked}-01` : monthOf(today)

  const search = (next: string, extra: Record<string, string> = {}) => ({
    ...(next === monthOf(today) ? {} : { mes: next.slice(0, 7) }),
    ...extra,
  })
  const panel = PANELS.find((key) => params.has(key))
  const open: OpenPanel = (key, value = '1') =>
    setParams(search(month, { [key]: value }), { replace: Boolean(panel) })
  const close = () => {
    setDraft(null)
    setParams(search(month), { replace: true })
  }
  const goTo = (next: string) => setParams(search(next))
  const toFields = (phrase: Phrase) => {
    setDraft(phrase)
    open('lancar')
  }
  const started = data.categories.length > 0
  const empty = ready && !started

  return (
    <>
      <Header {...{ month, today, goTo }} plain={empty || (!ready && !online)} />
      {ready && started ? (
        <Month {...{ finance, actions, month, open, goTo, toFields, launched, setLaunched }} />
      ) : isError && online ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar as finanças"
            description="Confira a conexão e tente de novo. O que você já lançou está salvo."
            onRetry={finance.refetch}
          />
        </Pane>
      ) : ready ? (
        <Welcome {...{ finance, actions }} />
      ) : online ? (
        <Loading />
      ) : (
        <OfflineLaunch {...{ finance, actions }} onFields={toFields} />
      )}
      {panel ? (
        <Panels
          key={`${panel}:${params.get(panel)}`}
          {...{ panel, finance, actions, month, open, close, draft, setLaunched }}
          value={params.get(panel) ?? ''}
        />
      ) : null}
    </>
  )
}

function Header({
  month,
  today,
  goTo,
  plain,
}: {
  month: string
  today: string
  goTo: (month: string) => void
  /** Sem mês para mostrar: só o nome da tela. */
  plain: boolean
}) {
  const { hidden, toggle } = useHiddenValues()
  const go = (n: number) => goTo(addMonths(month, n))
  return (
    <header className="flex min-h-[46px] flex-wrap items-center gap-x-1.5 gap-y-1 pt-1.5 max-[23.375rem]:gap-x-1 md:gap-x-3 md:px-1">
      <h1
        aria-live="polite"
        className="m-0 flex-1 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] whitespace-nowrap max-md:text-[24px] max-[23.375rem]:text-[21px] md:text-[36px]"
      >
        {plain ? (
          'Finanças'
        ) : (
          <>
            {capital(monthName(month))} <span className="font-medium text-fg-3">{month.slice(0, 4)}</span>
          </>
        )}
      </h1>
      {plain ? null : (
        <>
          {month === monthOf(today) ? null : (
            <TextButton className="px-1.5 max-[23.375rem]:order-9" onClick={() => goTo(monthOf(today))}>
              Este mês
            </TextButton>
          )}
          <Button variant="icon" aria-label="Mês anterior" onClick={() => go(-1)}>
            <IconChevronLeft />
          </Button>
          <Button variant="icon" aria-label="Próximo mês" onClick={() => go(1)}>
            <IconChevronRight />
          </Button>
        </>
      )}
      <Button
        variant="icon"
        aria-label="Esconder valores"
        aria-pressed={hidden}
        className={cn(hidden && 'text-lume!')}
        onClick={toggle}
      >
        {hidden ? <IconEyeOff /> : <IconEye />}
      </Button>
    </header>
  )
}

/** Pilhas vazias no lugar das moedas, para a tela não pular quando os números chegam. */
const Loading = () => (
  <div role="status" aria-busy="true" aria-label="Carregando finanças" className="grid gap-3.5 md:gap-5">
    <Pane className="gap-6! md:p-[26px]!">
      <Skeleton className="h-[58px] max-w-[420px] rounded-[16px]!" />
      <Skeleton className="h-[26px] rounded-[7px]!" />
      <div className="flex h-44 items-end gap-1 md:gap-2.5">
        {Array.from({ length: 31 }, (_, i) => (
          <Skeleton
            key={i}
            className={cn('min-w-0 flex-1 rounded-[4px]!', i % 3 === 2 && 'opacity-60')}
            style={{ height: `${28 + ((i * 37) % 52)}%` }}
          />
        ))}
      </div>
    </Pane>
    <div className="grid gap-3.5 md:gap-5 min-[73.75rem]:grid-cols-2">
      {[0, 1].map((i) => (
        <Pane key={i} className="gap-3!">
          {Array.from({ length: 4 }, (_, n) => (
            <Skeleton key={n} className="h-[52px] rounded-[16px]!" />
          ))}
        </Pane>
      ))}
    </div>
  </div>
)

function Month({
  finance,
  actions,
  month,
  open,
  goTo,
  toFields,
  launched,
  setLaunched,
}: {
  finance: Finance
  actions: FinanceActions
  month: string
  open: OpenPanel
  goTo: (month: string) => void
  toFields: (phrase: Phrase) => void
  launched: Launched | null
  setLaunched: (done: Launched) => void
}) {
  const { data, today } = finance
  const { money } = actions
  const { view, plan } = useMonth(finance, month)
  const phone = !useMediaQuery('(min-width: 48rem)')
  const [lit, setLit] = useState<Lit>(null)
  const [aim, setAim] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const cards = activeCards(data)
  const now = view.phase === 'now'

  const before = addMonths(month, -1)
  const missed = useMemo(
    () => (now ? forgotten(monthView(data, before, today)).length : 0),
    [now, data, before, today],
  )
  useLayoutEffect(() => {
    if (root.current && launched) dropCoins(root.current, launched)
  }, [launched])

  const openDue = (due: Due) =>
    due.kind === 'invoice' ? open('fatura', `${due.id}_${month.slice(0, 7)}`) : open('vencimento', due.id)
  const table = (
    <MonthTable
      {...{ finance, actions, view, plan, phone, launched, lit }}
      onLaunched={setLaunched}
      onLit={setLit}
      onAim={setAim}
      onDue={(id) => {
        const due = [...view.dues, ...view.incomes].find((d) => d.id === id)
        if (due) openDue(due)
      }}
      onFields={toFields}
      onCard={() => open('cartao', 'novo')}
    />
  )
  const spending = (
    <Spending
      {...{ view, money, phone, aim }}
      onLit={setLit}
      onOpen={(id) => open('gastos', id ?? 'sem')}
      onLimit={(id) => open('categoria', id)}
      onCreate={() => open('categoria', 'novo')}
      className="min-[73.75rem]:col-span-12 min-[83.1875rem]:col-span-7"
    />
  )
  const bills = (
    <Bills
      {...{ view, today, money }}
      forgotten={missed ? { count: missed, month: before } : null}
      onSettle={(due) => actions.settle(due, month, (id) => open('lancamento', id))}
      onUnsettle={actions.unsettle}
      onOpen={openDue}
      onCreate={() => open('conta', 'novo')}
      onMonth={goTo}
      className="min-[73.75rem]:col-span-5"
    />
  )
  const card = (
    <Card
      {...{ data, cards, month, today, money }}
      onEdit={(id) => open('cartao', id)}
      onOpen={(id, m) => open('fatura', `${id}_${m.slice(0, 7)}`)}
      className="min-[73.75rem]:col-span-7 min-[83.1875rem]:col-span-5"
    />
  )
  const entries = (
    <Entries
      {...{ data, month, today, money, phone }}
      canImport
      onOpen={(id) => open('lancamento', id)}
      onImport={() => open('importar')}
      className="min-[73.75rem]:col-span-12"
    />
  )
  const six = (
    <SixMonths
      {...{ data, month, today, money }}
      onMonth={goTo}
      className="min-[73.75rem]:col-span-12 min-[83.1875rem]:col-span-7"
    />
  )
  return (
    <div
      ref={root}
      className="grid min-w-0 grid-cols-1 gap-3.5 md:gap-5 min-[73.75rem]:grid-cols-12 [&>*:first-child]:col-span-full"
    >
      {table}
      {phone ? (
        <>
          {bills}
          {spending}
          {card}
          {entries}
          {six}
        </>
      ) : (
        <>
          {spending}
          {bills}
          {card}
          {six}
          {entries}
        </>
      )}
    </div>
  )
}

function Panels({
  panel,
  value,
  finance,
  actions,
  month,
  open,
  close,
  draft,
  setLaunched,
}: {
  panel: Panel
  value: string
  finance: Finance
  actions: FinanceActions
  month: string
  open: OpenPanel
  close: () => void
  draft: Phrase | null
  setLaunched: (done: Launched) => void
}) {
  const { data, today } = finance
  const { view } = useMonth(finance, month)
  const shared = { finance, actions, onClose: close }

  if (panel === 'lancar')
    return (
      <LaunchSheet {...shared} start={draft} onLaunched={setLaunched} onCard={() => open('cartao', 'novo')} />
    )
  // Os outros painéis partem do que está na conta: sem os dados, espera.
  if (!finance.ready) return null
  if (panel === 'importar') return data.categories.length ? <ImportSheet {...shared} /> : null
  if (panel === 'lancamento') {
    const entry = data.entries.find((e) => e.id === value)
    return entry ? <EntryForm {...shared} entry={entry} onBill={(id) => open('conta', id)} /> : null
  }
  if (panel === 'vencimento') {
    const due = [...view.dues, ...view.incomes].find((d) => d.bill?.id === value)
    return due ? (
      <DueSheet
        {...{ due, today }}
        money={actions.money}
        onSettle={(d) => actions.settle(d, month, (id) => open('lancamento', id))}
        onUnsettle={actions.unsettle}
        onEntry={(id) => open('lancamento', id)}
        onEdit={() => open('conta', due.id)}
        onClose={close}
      />
    ) : null
  }
  if (panel === 'conta') {
    const row = alive(data.bills).find((b) => b.id === value)
    return row || value === 'novo' ? <BillForm {...shared} row={row} /> : null
  }
  if (panel === 'categoria') {
    const row = alive(data.categories).find((c) => c.id === value)
    return row || value === 'novo' ? <CategoryForm {...shared} row={row} /> : null
  }
  if (panel === 'cartao') {
    const row = activeCards(data).find((c) => c.id === value)
    return row || value === 'novo' ? <CardForm {...shared} row={row} /> : null
  }
  if (panel === 'fatura') {
    const [id = '', of = ''] = value.split('_')
    const card = data.accounts.find((a) => a.id === id)
    return card ? (
      <InvoiceSheet
        {...shared}
        card={card}
        month={/^\d{4}-(?:0[1-9]|1[0-2])$/.test(of) ? `${of}-01` : month}
        several={activeCards(data).length > 1}
        onOpen={(entry) => open('lancamento', entry)}
        onEdit={() => open('cartao', id)}
      />
    ) : null
  }
  const category = value === 'sem' ? null : value
  return category === null || data.categories.some((c) => c.id === category) ? (
    <SpendSheet
      {...shared}
      {...{ category, view }}
      onOpen={(id) => open('lancamento', id)}
      onEdit={() => open('categoria', value)}
    />
  ) : null
}
