import { type ReactNode } from 'react'

import { Led, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { days, roughHours, SHORT_MONTHS } from '../labels'
import { type Level, type Year, type YearDay } from '../logic'
import { Big, Head } from './parts'

/** No celular cabem 23 semanas com quadradinhos que ainda se veem. */
const PHONE_WEEKS = 23

const LEVELS: Record<Level, string> = {
  0: 'bg-heat-0',
  1: 'bg-heat-1',
  2: 'bg-heat-2',
  3: 'bg-heat-3',
  4: 'bg-heat-4',
}

const cell = ({ level, state }: YearDay) =>
  cn(
    'aspect-square rounded-[3.5px]',
    state === 'future' ? 'inset-ring inset-ring-fg-1/7' : LEVELS[level],
    state === 'today' && 'shadow-lume ring-2 ring-lume',
  )

/** Um quadradinho por dia, das últimas 53 semanas. Mais claro é mais tempo de estudo. */
export function YearPane({ year, className }: { year: Year; className: string }) {
  const from = year.weeks.length - PHONE_WEEKS
  return (
    <Pane aria-label="Seu ano" className={className}>
      <Head title="Seu ano">
        <span className="text-[13px] text-fg-3">um quadradinho por dia</span>
      </Head>
      {year.days ? (
        <Stats year={year} />
      ) : (
        <p className="m-0 text-ui text-fg-2">
          Cada dia de estudo acende um quadradinho. Quanto mais tempo, mais claro.
        </p>
      )}
      <div
        role="img"
        aria-label={`${days(year.days)} com estudo nas últimas 53 semanas`}
        className="my-auto flex gap-[3px]"
      >
        {year.weeks.map((week, i) => {
          const first = week[0] as YearDay
          const month = first.day.slice(5, 7)
          const starts = i > 0 && month !== (year.weeks[i - 1]?.[0] as YearDay).day.slice(5, 7)
          return (
            <div
              key={first.day}
              className={cn('flex min-w-0 flex-1 flex-col gap-[3px]', i < from && 'max-sm:hidden')}
            >
              {/* O nome do mês é mais largo que a coluna: passa por cima das vizinhas, que estão vazias. */}
              <span className="h-[22px] overflow-visible text-[12px] whitespace-nowrap text-fg-3">
                {starts && i < year.weeks.length - 1 ? SHORT_MONTHS[Number(month) - 1] : ''}
              </span>
              {week.map((d) => (
                <span key={d.day} className={cell(d)} />
              ))}
            </div>
          )
        })}
      </div>
    </Pane>
  )
}

const Stats = ({ year }: { year: Year }) => (
  <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
    <Stat
      number={<Led text={String(year.days)} label={String(year.days)} tone="cool" className="h-[38px]" />}
    >
      {year.days === 1 ? 'dia com estudo' : 'dias com estudo'}
      <br />
      em {roughHours(year.ms)}
    </Stat>
    <Stat number={<Big className="text-[22px]">{days(year.current)}</Big>}>
      {year.current === 1 ? 'seguido' : 'seguidos'}
      <br />
      agora
    </Stat>
    <Stat number={<Big className="text-[22px]">{days(year.best)}</Big>}>
      melhor
      <br />
      sequência
    </Stat>
  </div>
)

const Stat = ({ number, children }: { number: ReactNode; children: ReactNode }) => (
  <div className="flex items-center gap-3">
    {number}
    <span className="text-[13px] leading-snug text-fg-2">{children}</span>
  </div>
)
