import { type FormEvent, useMemo, useState } from 'react'

import { Button, Input, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { readBills, readIncome } from '../begin'
import { coinScale } from '../days'
import { type Finance, type FinanceActions } from '../hooks'
import { wholeDown } from '../money'
import { dayNumber, daysIn, monthOf } from '../months'
import { Coins } from './Coins'
import { listText } from './labels'
import { TextButton } from './parts'
import { BigLed } from './Score'

const IDEAS = ['aluguel 2100 dia 5', 'internet 120 dia 10', 'academia 130 dia 15']
const HEIGHT = 130
const PITCH = 10

/** A primeira vez: uma pergunta, e as pilhas crescem enquanto a pessoa responde. */
export function Welcome({ finance, actions }: { finance: Finance; actions: FinanceActions }) {
  const { today, online } = finance
  const { start, money } = actions
  const [income, setIncome] = useState('')
  const [bills, setBills] = useState('')
  const [tried, setTried] = useState(false)

  const { entry, out } = useMemo(() => {
    const context = { today, categories: [], cards: [], history: [] }
    return { entry: readIncome(income, context), out: readBills(bills, context) }
  }, [income, bills, today])
  const free = (entry?.cents ?? 0) - out.reduce((total, b) => total + b.cents, 0)
  const last = daysIn(monthOf(today))
  const first = dayNumber(today)
  const left = last - first + 1
  const share = Math.max(0, free / left)

  function submit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (entry) start.mutate([entry, ...out])
  }
  const blocked = !online || start.isPending
  return (
    <Pane as="section" aria-label="Primeira vez" className="gap-5! px-4! py-5! md:p-7!">
      <div>
        <h2 className="m-0 mb-1.5 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] md:text-[28px]">
          Quanto entra por mês?
        </h2>
        <p className="m-0 text-[15px] leading-normal text-fg-2">
          Com isso o app já diz quanto dá para gastar por dia.
        </p>
      </div>
      <form
        noValidate
        onSubmit={submit}
        className="grid grid-cols-1 items-start gap-4 md:grid-cols-[200px_minmax(0,1fr)_auto]"
      >
        <Input
          label="O que entra"
          inputMode="decimal"
          autoComplete="off"
          placeholder="7800"
          value={income}
          error={tried && !entry ? 'Escreva o valor, como 7800.' : undefined}
          inputClassName="h-[50px] tabular"
          onChange={(e) => setIncome(e.target.value)}
        />
        <Input
          label="O que sai todo mês, se quiser"
          autoComplete="off"
          placeholder="aluguel 2100 dia 5, internet 120 dia 10"
          maxLength={600}
          value={bills}
          inputClassName="h-[50px]"
          onChange={(e) => setBills(e.target.value)}
        />
        <Button type="submit" disabled={blocked} className="min-h-[50px]! md:mt-[26px]">
          {start.isPending ? 'Preparando…' : 'Começar'}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {IDEAS.filter((idea) => !bills.includes(idea)).map((idea) => (
          <Button
            key={idea}
            variant="outline"
            size="sm"
            onClick={() => setBills(bills.trim() ? `${bills.trim().replace(/,$/, '')}, ${idea}` : idea)}
          >
            {idea}
          </Button>
        ))}
      </div>
      {start.isError ? (
        <p role="alert" className="m-0 text-[14px] font-semibold text-danger-fg">
          ! Não deu para começar. Confira a conexão e tente de novo.
        </p>
      ) : !online ? (
        <p role="status" className="m-0 text-[14px] text-fg-2">
          Para começar, precisa de internet.
        </p>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3 pt-1">
        <BigLed cents={share} money={money} off={!entry} still className="h-[52px]" />
        <p className="m-0 min-w-0 text-[17px] leading-[1.35] tracking-[-0.015em] text-fg-2 max-md:basis-full">
          <span className="sr-only">{entry ? money.round(wholeDown(share)) : ''} </span>
          por dia, até dia {last}
          <strong className="block font-semibold text-fg-1">
            {!entry
              ? 'As pilhas crescem enquanto você escreve'
              : free < 0
                ? `Faltam ${money.round(free)}: sai mais do que entra`
                : `${money.round(free)} livres`}
          </strong>
          {out.length ? (
            <span className="mt-[3px] block text-[13.5px] tracking-normal">
              Já fora: {listText(out.map((b) => `${b.name.toLowerCase()} no dia ${dayNumber(b.day)}`))}.
            </span>
          ) : null}
        </p>
      </div>
      <Preview share={entry ? share : null} left={left} first={first} />
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <p className="m-0 text-[13px] leading-[1.45] text-fg-3">
          Fica separado de tudo do trabalho, e nada fica guardado no aparelho.
        </p>
        <TextButton disabled={blocked} className="-my-2 disabled:opacity-50" onClick={() => start.mutate([])}>
          Começar sem isso
        </TextButton>
      </div>
    </Pane>
  )
}

/** Os dias que faltam, cada um com a sua parte. */
function Preview({ share, left, first }: { share: number | null; left: number; first: number }) {
  const { worth, pitch } = coinScale({ totals: [], share: share ?? 0, today: 0 }, HEIGHT, PITCH)
  const columns = { gridTemplateColumns: `repeat(${left}, minmax(0, 1fr))` }
  return (
    <div aria-hidden="true">
      <div className="grid border-b border-line-strong" style={{ ...columns, height: HEIGHT }}>
        {Array.from({ length: left }, (_, i) => (
          <div key={i} className={cn('flex items-end justify-center rounded-t-[10px]', i === 0 && 'day-now')}>
            <div className="flex w-[82%] max-w-7 flex-col-reverse gap-px">
              {share ? (
                <Coins
                  cents={share}
                  worth={worth}
                  height={pitch - 1}
                  className={cn('coin', i ? 'cash-free' : 'cash-now')}
                />
              ) : (
                Array.from({ length: 4 }, (_, n) => <span key={n} className="coin-hole h-[9px]" />)
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="grid pt-1.5 text-center text-[12px] text-fg-3 tabular" style={columns}>
        {Array.from({ length: left }, (_, i) => (
          <span key={i} className="flex h-[18px] min-w-0 justify-center">
            {i === 0 ? (
              <span className="font-semibold text-lume">hoje</span>
            ) : (first + i) % 7 === 0 && i > 2 ? (
              <span>{first + i}</span>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  )
}
