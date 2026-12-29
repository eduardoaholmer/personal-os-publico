import { type ReactNode, useMemo, useRef, useState } from 'react'

import {
  Art,
  Button,
  fieldClass,
  IconChevronUpDown,
  IconDownload,
  Input,
  Select,
  Sheet,
  SheetTitle,
} from '@/components/ui'
import { normalize } from '@/lib/parse-capture'
import { cn } from '@/lib/cn'
import { addDays, localDateKey, localTime, relativeDayLabel, shortDate } from '@/lib/dates'

import {
  type BankAccount,
  bankLabel,
  invoiceOf,
  type LiveStatement,
  useBankAccounts,
  useBankStatement,
} from '../bank'
import { choiceValue, readChoice } from '../choices'
import { type Finance, type FinanceActions } from '../hooks'
import extrato from '../img/extrato.svg'
import { alive, invoiceTotal } from '../logic'
import {
  buildImport,
  type Choice,
  choose,
  guessInvoice,
  type ImportRow,
  planImport,
  type Target,
} from '../match'
import { addMonths, type CardDays as Days, invoiceDue, invoiceMonth, monthLabel, monthOf } from '../months'
import {
  decode,
  orient,
  readStatement,
  type Statement,
  StatementError,
  type StatementLine,
} from '../statement'
import { type FinanceData } from '../types'
import { ChoiceOptions } from './fields'
import { CardDays } from './forms'
import { brDay } from './labels'

type Props = { finance: Finance; actions: FinanceActions; onClose: () => void }
type File_ = { name: string; statement: Statement | LiveStatement }
/** O que a pessoa mudou na prévia, na ordem: refaz sobre qualquer releitura do arquivo. */
type Change = { id: string; choice: Choice } | { id: string; include: boolean }

const MAX_BYTES = 5_000_000
/** Quanto da conta mostrar, quando vem do banco. */
const PERIODS = [
  [30, 'Últimos 30 dias'],
  [90, 'Últimos 90 dias'],
  [365, 'Últimos 12 meses'],
] as const
const isLive = (statement: Statement | LiveStatement): statement is LiveStatement => 'totals' in statement
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

async function readFile(file: File, today: string): Promise<Statement> {
  if (file.size > MAX_BYTES)
    throw new StatementError('O arquivo é grande demais. Exporte um período menor e tente de novo.')
  const text = decode(await file.arrayBuffer())
  if (/^(?:%PDF|PK)/.test(text) || /\.(?:pdf|xlsx?|zip)$/i.test(file.name))
    throw new StatementError(
      'Este formato não dá para ler com segurança. No app do banco, exporte em OFX ou em CSV.',
    )
  return readStatement(text, today)
}

/** De onde o arquivo parece ser: a conta com o nome do banco, a única do tipo ou uma nova. */
function guessOrigin({ kind, bank }: Statement, data: FinanceData): string {
  const same = alive(data.accounts).filter((a) => a.kind === (kind ?? 'bank'))
  const named = bank ? same.find((a) => normalize(a.name).includes(normalize(bank))) : undefined
  const only = !bank && same.length === 1 ? same[0] : undefined
  return (named ?? only)?.id ?? (kind === 'card' ? 'card' : 'bank')
}

/** Miolo rolável; o rodapé fica sempre à vista. */
const BODY = 'flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 md:p-6'

/** Importar extrato: escolher o arquivo, conferir cada linha e só então gravar. */
export function ImportSheet({ finance, actions, onClose }: Props) {
  const [file, setFile] = useState<File_ | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { today, online, data } = finance
  const banks = useBankAccounts(online)
  const reading = useBankStatement()
  const linked = banks.data ?? []

  function fetchBank(account: BankAccount) {
    setError(null)
    reading.mutate(account, {
      onSuccess: (statement) => setFile({ name: account.id, statement }),
      onError: (cause) =>
        setError(
          cause instanceof StatementError
            ? cause.message
            : 'Não deu para buscar no banco. Confira a conexão e tente de novo.',
        ),
    })
  }

  async function open(picked: File | undefined) {
    if (!picked) return
    setError(null)
    try {
      setFile({ name: picked.name, statement: await readFile(picked, today) })
    } catch (cause) {
      setError(
        cause instanceof StatementError ? cause.message : 'Não deu para abrir este arquivo. Tente de novo.',
      )
    }
  }

  const header = (
    <div className="flex items-start gap-4">
      <Art src={extrato} size={92} className="max-md:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:self-center">
        <SheetTitle onClose={onClose}>Importar extrato</SheetTitle>
        <p className="m-0 text-ui break-words text-fg-2">
          {file
            ? describe(file, today)
            : linked.length
              ? 'Direto do banco, ou de um arquivo OFX ou CSV.'
              : 'Do banco ou da fatura do cartão, em OFX ou CSV.'}
        </p>
      </div>
    </div>
  )

  return (
    <Sheet
      open
      onClose={onClose}
      label="Importar extrato"
      className="md:m-auto md:h-fit md:max-h-[94dvh] md:w-[min(860px,94vw)]"
    >
      <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden glass-strong md:rounded-panel">
        {file && online && data.categories.length ? (
          <Preview
            key={file.name}
            {...{ file, finance, actions, onClose, header }}
            onBack={() => setFile(null)}
          />
        ) : (
          <div className={BODY}>
            {header}
            {online ? (
              <>
                {linked.length ? (
                  <Banks
                    accounts={linked}
                    busy={reading.isPending ? reading.variables.id : null}
                    onPick={fetchBank}
                  />
                ) : null}
                {/* Só avisa quem tem banco ligado: para os outros, a busca nem existe. */}
                {banks.error instanceof StatementError ? (
                  <div className="flex flex-col gap-2.5 md:items-start">
                    <p role="alert" className="m-0 text-ui font-medium text-danger-fg">
                      ! {banks.error.message}
                    </p>
                    <Button variant="glass" disabled={banks.isFetching} onClick={() => void banks.refetch()}>
                      {banks.isFetching ? 'Tentando…' : 'Tentar de novo'}
                    </Button>
                  </div>
                ) : null}
                <Picker
                  error={error}
                  second={linked.length > 0}
                  busy={reading.isPending}
                  onPick={(picked) => void open(picked)}
                />
              </>
            ) : (
              <p role="status" className="m-0 text-ui text-fg-2">
                Importar precisa de internet: nada de Finanças fica guardado no aparelho. Volte quando a
                conexão voltar.
              </p>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}

const accountLabel = (account: BankAccount) =>
  `${account.kind === 'card' ? 'Cartão' : 'Conta'} ${bankLabel(account)}`

function describe({ name, statement }: File_, today: string) {
  const { lines } = statement
  if (isLive(statement)) {
    const { updated_at } = statement.account
    const at = updated_at ? new Date(updated_at) : null
    return `${accountLabel(statement.account)}, direto do banco.${
      at ? ` Atualizado ${whenPast(localDateKey(at), today)}, às ${localTime(at)}.` : ''
    }`
  }
  const days = lines.map((l) => l.day).sort()
  const [first = today, last = today] = [days[0], days.at(-1)]
  const year = Number(today.slice(0, 4))
  const from = first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : shortDate(first, year)
  const span = first === last ? shortDate(first, year) : `de ${from} a ${shortDate(last, year)}`
  return `${name} · ${count(lines.length, 'lançamento', 'lançamentos')}, ${span}`
}

function Banks({
  accounts,
  busy,
  onPick,
}: {
  accounts: BankAccount[]
  /** A conta que está sendo lida. */
  busy: string | null
  onPick: (account: BankAccount) => void
}) {
  return (
    <section aria-label="Buscar no banco" className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
        {accounts.map((account) => {
          const same = accounts.filter((a) => accountLabel(a) === accountLabel(account)).length > 1
          return (
            <Button key={account.id} disabled={busy !== null} onClick={() => onPick(account)}>
              {busy === account.id
                ? 'Buscando…'
                : `Buscar ${accountLabel(account)}${same ? ` (${account.name})` : ''}`}
            </Button>
          )
        })}
      </div>
      <p className="m-0 text-caption text-fg-3">
        O banco atualiza uma vez por dia. Você confere tudo antes de gravar.
      </p>
    </section>
  )
}

function Picker({
  error,
  second,
  busy,
  onPick,
}: {
  error: string | null
  /** O banco já está ligado: o arquivo é o segundo caminho. */
  second: boolean
  busy: boolean
  onPick: (file: File | undefined) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className={cn('flex flex-col gap-4', second && 'border-t border-divider pt-5')}>
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-ui text-fg-2">
        <li>No app ou no site do banco, abra o extrato ou a fatura e toque em exportar.</li>
        <li>Escolha OFX. Se não houver, CSV.</li>
        <li>Abra o arquivo aqui. Você confere tudo antes de gravar.</li>
      </ol>
      {error ? (
        <p role="alert" className="m-0 text-ui font-medium text-danger-fg">
          ! {error}
        </p>
      ) : null}
      <input
        ref={input}
        type="file"
        aria-label="Arquivo do extrato"
        accept=".ofx,.csv,.txt,text/csv,application/x-ofx"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onPick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button
        variant={second ? 'glass' : undefined}
        className="md:self-start"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <IconDownload />
        Escolher arquivo
      </Button>
      <Private />
    </div>
  )
}

const Private = ({ live = false }) => (
  <p className="m-0 text-caption text-fg-3">
    {live ? 'O que veio do banco não é guardado.' : 'O arquivo é lido no seu aparelho e não é guardado.'} Só o
    que você confirmar vai para a sua conta.
  </p>
)

/** Do cartão, o banco manda todas as faturas juntas: fica só a escolhida. Sem `days`, tudo. */
function useInvoiceLines(all: StatementLine[], days: Days | null, month: string) {
  const [closing_day, due_day] = [days?.closing_day ?? null, days?.due_day ?? null]
  const split = days !== null
  return useMemo(
    () => (split ? all.filter((l) => invoiceOf(l, { closing_day, due_day }) === month) : all),
    [all, split, closing_day, due_day, month],
  )
}

/** A prévia: o arquivo comparado com a conta, mais o que a pessoa mudou, e o que isso grava. */
function usePlan(input: {
  lines: StatementLine[]
  ready: boolean
  accountId: string | null
  newId: string
  kind: Target['kind']
  month: string
  /** Mostra e grava só deste dia em diante. A comparação usa tudo, para a borda não confundir. */
  since: string
  changes: Change[]
  data: FinanceData
  today: string
}) {
  const { lines, ready, accountId, newId, kind, month, since, changes, data, today } = input
  const target = useMemo(
    (): Target => ({ account: accountId ? { id: accountId } : null, kind, month }),
    [accountId, kind, month],
  )
  const plan = useMemo(
    () => (ready ? planImport(lines, target, data, today).filter((r) => r.line.day >= since) : []),
    [ready, lines, target, data, today, since],
  )
  return useMemo(() => {
    const rows = changes.reduce(
      (list, change) =>
        'choice' in change
          ? choose(list, change.id, change.choice)
          : list.map((r) => (r.id === change.id ? { ...r, include: change.include } : r)),
      plan,
    )
    return { rows, result: buildImport(rows, accountId ?? newId, target, data) }
  }, [changes, plan, accountId, newId, target, data])
}

function Preview({
  file: { statement },
  finance,
  actions,
  onClose,
  header,
  onBack,
}: Props & { file: File_; header: ReactNode; onBack: () => void }) {
  const { data, today } = finance
  const { money, importing } = actions
  const live = isLive(statement) ? statement : null
  const [origin, setOrigin] = useState(() => guessOrigin(statement, data))
  const [name, setName] = useState(statement.bank ?? '')
  const [closing, setClosing] = useState(live?.account.closing_day ?? null)
  const [due, setDue] = useState(live?.account.due_day ?? null)
  const [invoice, setInvoice] = useState<string | null>(null)
  const [period, setPeriod] = useState<number>(PERIODS[0][0])
  const [changes, setChanges] = useState<Change[]>([])
  const [tried, setTried] = useState(false)
  // Fixo enquanto o painel está aberto: tentar de novo não cria uma segunda conta.
  const [newId] = useState(() => crypto.randomUUID())

  const account = alive(data.accounts).find((a) => a.id === origin) ?? null
  const kind = account?.kind ?? (origin === 'card' ? 'card' : 'bank')
  const isCard = kind === 'card'
  const cards = data.accounts.filter((a) => a.kind === 'card')
  const days = isCard
    ? { closing_day: account?.closing_day ?? closing, due_day: account?.due_day ?? due }
    : null
  const all = useMemo(() => orient(statement, kind), [statement, kind])
  const ready = !days || (days.closing_day !== null && days.due_day !== null)
  // O arquivo é de uma fatura só, e a maioria das compras diz qual. Do banco vêm todas: abre na atual.
  const guessed =
    days && ready
      ? live
        ? invoiceMonth(today, days)
        : (guessInvoice(all, days) ?? monthOf(today))
      : monthOf(today)
  const month = isCard ? (invoice ?? guessed) : monthOf(today)
  const lines = useInvoiceLines(all, live && days, month)
  const invoices =
    live && days ? all.map((l) => invoiceOf(l, days)) : [-1, 0, 1].map((n) => addMonths(guessed, n))
  const since = live && !isCard ? addDays(today, -period) : ''
  const accountId = account?.id ?? null

  const { rows, result } = usePlan({
    ...{ lines, ready, accountId, newId, kind, month, since, changes, data, today },
  })
  const chosen = rows.filter((r) => r.include).length
  const missing = rows.filter((r) => r.include && r.choice.to === 'none' && r.line.cents < 0).length
  const states = (state: ImportRow['state']) => rows.filter((r) => r.state === state).length
  const needsName = !account && !name.trim()
  // A fatura fechada tem o total do banco: se não bater, faltou ou sobrou alguma linha.
  const official = isCard ? live?.totals[month] : undefined
  const found = -rows.reduce((sum, r) => (r.state === 'payment' ? sum : sum + r.line.cents), 0)
  const differs = official !== undefined && Math.abs(official - found) > 2

  function submit() {
    setTried(true)
    if (needsName || !ready || (!chosen && !result.links.length)) return
    importing.mutate(
      {
        account: account
          ? null
          : {
              id: newId,
              kind,
              name: name.trim(),
              closing_day: days?.closing_day ?? null,
              due_day: days?.due_day ?? null,
              limit_cents: null,
              remind_days: isCard ? 2 : null,
            },
        entries: result.entries,
        links: result.links,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <>
      <div className={BODY}>
        {header}
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Select
            label="De onde é"
            value={origin}
            hint={statement.kind ? undefined : 'O arquivo não diz. Confira se é da conta ou do cartão.'}
            onChange={(e) => {
              setOrigin(e.target.value)
              setInvoice(null)
              setChanges([])
            }}
          >
            {/* O banco diz se é conta ou cartão; o arquivo, nem sempre. */}
            {alive(data.accounts)
              .filter((a) => !live || a.kind === live.kind)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.kind === 'card' ? `Cartão ${a.name}` : a.name}
                </option>
              ))}
            {live?.kind === 'card' ? null : <option value="bank">Conta de banco nova</option>}
            {live?.kind === 'bank' ? null : <option value="card">Cartão novo</option>}
          </Select>
          {account ? null : (
            <Input
              label={isCard ? 'Nome do cartão' : 'Nome da conta'}
              placeholder="Nubank"
              value={name}
              maxLength={60}
              error={tried && needsName ? 'Dê um nome para reconhecer depois.' : undefined}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {isCard && !account ? (
            <CardDays closing={closing} due={due} setClosing={setClosing} setDue={setDue} tried={tried} />
          ) : null}
          {days && ready ? (
            <Select
              label="Qual fatura"
              value={month}
              onChange={(e) => {
                setInvoice(e.target.value)
                // Do banco, cada fatura tem as suas linhas: o que foi mudado era das outras.
                if (live) setChanges([])
              }}
            >
              {[...new Set([...invoices, guessed, month])].sort().map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m, today)}, vence {brDay(invoiceDue(m, days))}
                </option>
              ))}
            </Select>
          ) : null}
          {live && !isCard ? (
            <Select label="Período" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
              {PERIODS.map(([n, label]) => (
                <option key={n} value={n}>
                  {label}
                </option>
              ))}
            </Select>
          ) : null}
        </div>

        {ready && live && !rows.length ? (
          <p role="status" className="m-0 text-ui text-fg-2">
            {isCard ? 'O banco não mandou nada nesta fatura.' : 'O banco não mandou nada neste período.'}
          </p>
        ) : ready ? (
          <>
            {differs ? (
              <p role="status" className="m-0 text-ui font-medium text-warning-fg">
                ! O banco diz que esta fatura fechou em {money.full(official)}, mas o que chegou soma{' '}
                {money.full(found)}. Confira no app do banco antes de importar.
              </p>
            ) : null}
            <ul
              aria-label={live ? 'Resumo do banco' : 'Resumo do arquivo'}
              className="m-0 grid list-none gap-3 p-0 md:grid-cols-3"
            >
              <Count n={states('new')} title={states('new') === 1 ? 'novo' : 'novos'} tone="text-success">
                {missing ? `${missing} sem categoria` : 'com categoria sugerida'}
              </Count>
              <Count n={states('here')} title={states('here') === 1 ? 'já estava aqui' : 'já estavam aqui'}>
                {states('here') === 1 ? 'fica de fora, sem repetir' : 'ficam de fora, sem repetir'}
              </Count>
              <Count n={states('payment')} title="pagamento de fatura">
                não conta duas vezes
              </Count>
            </ul>
            <ul
              aria-label={live ? 'Lançamentos do banco' : 'Lançamentos do arquivo'}
              className="m-0 flex list-none flex-col p-0"
            >
              {rows.map((row) => (
                <Row
                  key={row.id}
                  {...{ row, data, today, isCard, money }}
                  cards={cards}
                  onChange={(change) => setChanges((list) => [...list, change])}
                />
              ))}
            </ul>
          </>
        ) : (
          <p role="status" className="m-0 text-ui text-fg-2">
            Diga em que dia a fatura fecha e em que dia vence para ver os lançamentos.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-divider p-5 py-4 md:flex-row md:items-center md:px-6">
        <div className="flex flex-1 flex-col gap-1">
          {importing.isError ? (
            <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
              ! Não deu para importar e nenhum lançamento foi gravado. Confira a conexão e tente de novo.
            </p>
          ) : null}
          {result.future ? (
            <p className="m-0 text-caption text-fg-2">
              Inclui {count(result.future, 'parcela que ainda vai vencer', 'parcelas que ainda vão vencer')}.
            </p>
          ) : null}
          <Private live={live !== null} />
        </div>
        <div className="flex gap-2.5">
          <Button variant="glass" className="max-md:flex-1" onClick={onBack}>
            {live ? 'Voltar' : 'Trocar arquivo'}
          </Button>
          <Button
            className="max-md:flex-1"
            disabled={importing.isPending || (ready && !chosen && !result.links.length)}
            onClick={submit}
          >
            {importing.isPending
              ? 'Importando…'
              : chosen
                ? `Importar ${chosen}`
                : ready
                  ? 'Concluir'
                  : 'Importar'}
          </Button>
        </div>
      </div>
    </>
  )
}

const Count = ({
  n,
  title,
  tone,
  children,
}: {
  n: number
  title: string
  tone?: string
  children: ReactNode
}) => (
  <li className="flex items-center gap-3 rounded-card border border-line bg-field px-4 py-3">
    <span className={cn('font-display text-metric tabular', n ? tone : 'text-fg-2')}>{n}</span>
    <span className="flex flex-col">
      <span className="text-ui font-semibold">{title}</span>
      <span className="text-caption text-fg-3">{children}</span>
    </span>
  </li>
)

/** "hoje", "ontem" ou "em 19 dez". */
function whenPast(day: string, today: string) {
  const label = relativeDayLabel(day, today)
  return /^(?:Hoje|Ontem)$/.test(label) ? label.toLowerCase() : `em ${label}`
}

function Row({
  row,
  data,
  today,
  isCard,
  cards,
  money,
  onChange,
}: {
  row: ImportRow
  data: FinanceData
  today: string
  isCard: boolean
  cards: FinanceData['accounts']
  money: FinanceActions['money']
  onChange: (change: Change) => void
}) {
  const { line, choice, include, state, match, from } = row
  const income = line.cents > 0
  const unset = include && !income && choice.to === 'none'
  const counted =
    choice.to === 'payment' && choice.cardId && invoiceTotal(data, choice.cardId, choice.month) > 0
  const notes = [
    line.installment ? `parcela ${line.installment} de ${line.installments}` : null,
    state === 'here'
      ? match
        ? `já lançado ${whenPast(match.day, today)} como “${match.description}”`
        : 'já importado antes'
      : null,
    state === 'payment'
      ? isCard
        ? 'pagamento da fatura anterior'
        : counted
          ? 'as compras dela já foram contadas'
          : 'conta como cartão, porque as compras não estão aqui'
      : null,
    include && from === 'learned' ? 'aprendida com os seus lançamentos' : null,
    include && from === 'guess' ? 'categoria sugerida' : null,
    include && from === 'bill' ? 'mesmo valor e época da conta' : null,
  ].filter(Boolean)

  return (
    <li
      className={cn(
        'grid min-h-14 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t border-divider py-2 first:border-0',
        'md:grid-cols-[24px_52px_minmax(0,1fr)_200px_104px]',
        !include && 'text-fg-2',
      )}
    >
      <input
        type="checkbox"
        checked={include}
        aria-label={`Importar ${line.description}, ${money.full(Math.abs(line.cents))}`}
        onChange={(e) => onChange({ id: row.id, include: e.target.checked })}
        className="hit-area m-0 size-[20px] cursor-pointer accent-accent focus-visible:shadow-focus"
      />
      <span className="text-caption text-fg-3 tabular max-md:hidden">
        {shortDate(line.day, Number(today.slice(0, 4)))}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-ui font-medium break-words">{line.description}</span>
        <span className="text-caption text-fg-3">
          <span className="md:hidden">
            {shortDate(line.day, Number(today.slice(0, 4)))}
            {notes.length ? ' · ' : ''}
          </span>
          {notes.join(' · ')}
        </span>
      </span>
      {include ? (
        <span className="relative max-md:col-span-2 max-md:col-start-2 max-md:row-start-2">
          <select
            aria-label={`Para onde vai ${line.description}`}
            value={choiceValue(choice)}
            onChange={(e) =>
              onChange({
                id: row.id,
                choice: readChoice(e.target.value, line.day, { bills: data.bills, cards }),
              })
            }
            className={cn(
              fieldClass,
              'min-h-11 cursor-pointer appearance-none pr-9 text-[13px] [&>option]:bg-surface-solid',
              unset && 'border-warning/50 text-warning-fg',
            )}
          >
            <ChoiceOptions
              choice={choice}
              income={income}
              onCard={isCard}
              categories={data.categories}
              bills={data.bills}
              cards={data.accounts.filter((a) => a.kind === 'card')}
              none="! Escolher categoria"
            />
          </select>
          <IconChevronUpDown
            size={15}
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-3"
          />
        </span>
      ) : (
        <span className="text-caption text-fg-3 max-md:hidden">fica de fora</span>
      )}
      <span
        className={cn(
          'text-right text-ui font-semibold whitespace-nowrap tabular max-md:col-start-3 max-md:row-start-1',
          income && include && 'text-success',
        )}
      >
        {income ? '+' : '−'} {money.plain(line.cents)}
      </span>
    </li>
  )
}
