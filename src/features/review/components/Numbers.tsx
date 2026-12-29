import { ErrorState, Pane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Review } from '../hooks'
import { weekLabel } from '../logic'
import { type Metric } from '../numbers'

/** Cada número com as seis últimas semanas. A frase diz o que saiu do costume. */
export function Numbers({ review }: { review: Review }) {
  const { numbers, counted } = review
  if (counted.isError)
    return (
      <Pane aria-label="A semana em números">
        <ErrorState
          title="Os números não carregaram"
          description="O resto da revisão continua valendo."
          onRetry={counted.refetch}
        />
      </Pane>
    )
  if (review.history.stuck)
    return (
      <Pane aria-label="A semana em números">
        <p role="status" className="m-0 text-[14px] text-fg-2">
          As seis semanas aparecem aqui quando a internet voltar.
        </p>
      </Pane>
    )
  if (!counted.isPending && !numbers.metrics.length) return null
  return (
    <Pane aria-label="A semana em números" aria-busy={counted.isPending} className="gap-3.5!">
      {counted.isPending ? (
        <Loading />
      ) : (
        <>
          <header className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
            <h2 className="m-0 font-display text-[18px] leading-tight font-semibold tracking-[-0.02em]">
              {numbers.title}
            </h2>
            <p className="m-0 text-[13px] text-fg-3">Seis semanas em barras, e a diferença para a anterior</p>
          </header>
          <Grid n={numbers.metrics.length}>
            {numbers.metrics.map((metric) => (
              <Figure key={metric.kind} metric={metric} weeks={numbers.weeks} />
            ))}
          </Grid>
        </>
      )}
    </Pane>
  )
}

const COLUMNS: Record<number, string> = {
  1: '',
  2: 'min-[73.75rem]:grid-cols-2',
  3: 'min-[73.75rem]:grid-cols-3',
  4: 'min-[73.75rem]:grid-cols-4',
  5: 'min-[73.75rem]:grid-cols-5',
  6: 'min-[73.75rem]:grid-cols-6',
}

/** A linha entre as colunas: a primeira de cada fileira fica fora da vista, qualquer que seja a conta. */
function Grid({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden">
      <ul
        className={cn(
          'm-0 -ml-[17px] grid list-none gap-y-5 p-0 min-[83.1875rem]:-ml-[19px]',
          n > 1 && 'grid-cols-2',
          n > 2 && 'md:grid-cols-3',
          COLUMNS[n],
        )}
      >
        {children}
      </ul>
    </div>
  )
}

const cell = 'min-w-0 border-l border-divider px-4 min-[83.1875rem]:px-[18px]'

function Figure({ metric, weeks }: { metric: Metric; weeks: string[] }) {
  const { values, texts, unit, change } = metric
  const top = Math.max(1, ...values)
  const last = values.length - 1
  return (
    <li className={cell}>
      <div aria-hidden="true" className="mb-3 flex h-[46px] items-end gap-[5px]">
        {values.map((value, i) => (
          <i
            key={weeks[i]}
            title={`${weekLabel(weeks[i] as string)}: ${texts[i]}`}
            style={{ height: `${Math.round((value / top) * 100)}%` }}
            className={cn(
              'block min-h-1 max-w-5 flex-1 rounded-[5px]',
              i === last ? 'bar-now' : 'bg-bar-past',
            )}
          />
        ))}
      </div>
      <p className="m-0 flex flex-wrap items-baseline gap-x-[7px] whitespace-nowrap">
        <b className="font-display text-[30px] leading-[1.1] font-semibold tracking-[-0.04em] tabular">
          {texts[last]}
        </b>{' '}
        <span className="text-[13px] text-fg-2">{unit}</span>
      </p>
      <p className={cn('m-0 mt-[3px] text-[13px]', change.up ? 'font-medium text-tick-on' : 'text-fg-2')}>
        {change.text}
        {/(mais|menos)$/.test(change.text) ? <span className="sr-only"> que na semana anterior</span> : null}
      </p>
    </li>
  )
}

function Loading() {
  return (
    <>
      <span className="sr-only">Contando a semana</span>
      <Skeleton className="h-5 w-64 max-w-full" />
      <Grid n={6}>
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className={cn(cell, 'flex flex-col gap-3')}>
            <Skeleton className="h-[46px] w-full" />
            <Skeleton className="h-8 w-20 max-w-full" />
            <Skeleton className="h-3.5 w-14" />
          </li>
        ))}
      </Grid>
    </>
  )
}
