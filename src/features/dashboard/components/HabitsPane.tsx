import { type HabitOverview, HabitRow } from '@/features/habits'

import { Block, BlockError, RowsSkeleton } from './parts'

/** Os hábitos que contam hoje: um toque marca, e os pontos contam os últimos dias. */
export function HabitsPane({ habits }: { habits: HabitOverview }) {
  const { asked, doneToday, today, weekStart, isPending, isError, refetch } = habits
  return (
    <Block
      title="Hábitos"
      note={asked.length ? `${doneToday} de ${asked.length} hoje` : undefined}
      link={{ to: '/habitos', label: 'Ver' }}
    >
      {isError ? (
        <BlockError what="os hábitos" onRetry={refetch} />
      ) : isPending ? (
        <RowsSkeleton label="Carregando hábitos" />
      ) : asked.length ? (
        <>
          <ul className="m-0 flex flex-1 list-none flex-col p-0">
            {asked.map((habit) => (
              <li key={habit.id} className="border-t border-divider first:border-t-0">
                <HabitRow habit={habit} today={today} weekStart={weekStart} />
              </li>
            ))}
          </ul>
          <p className="m-0 text-[13px] text-fg-3">Os 6 dias antes e o de hoje, no anel</p>
        </>
      ) : (
        <p className="m-auto py-5 text-center text-[14.5px] text-fg-2">Hoje nenhum hábito pede nada.</p>
      )}
    </Block>
  )
}
