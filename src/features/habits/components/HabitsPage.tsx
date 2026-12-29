import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { ErrorState, Pane, Sheet, Skeleton } from '@/components/ui'
import { useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { type HabitOverview, useHabitOverview, useHabits } from '../hooks'
import { useMarking } from '../useMarking'
import { Days, DayStrip } from './Days'
import { FirstHabit } from './FirstHabit'
import { Goals } from './Goals'
import { HabitDetails } from './HabitDetails'
import { HabitForm } from './HabitForm'
import { NewHabit } from './NewHabit'
import { Ropes, RopesLoading } from './Ropes'
import { Score } from './Score'

const TODAY_PANE = 'gap-3! px-3.5! pt-4! pb-3! md:gap-3.5! md:px-[22px]! md:pt-5! md:pb-4!'
/** Seis meses no computador; no celular, o que cabe na largura do dedo. */
const WEEKS = 26
const WEEKS_PHONE = 16

/** Hábitos: uma corda por hábito com hoje na ponta, os meses do escolhido e as metas. */
export function HabitsPage() {
  const overview = useHabitOverview()
  const all = useHabits()
  const { workspace } = useWorkspaceFilter()
  const phone = !useMediaQuery('(min-width: 768px)')
  const [params, setParams] = useSearchParams()
  const [fresh, setFresh] = useState<string | null>(null)
  const { habits } = overview
  const formId = params.get('editar')
  const editing = habits.find((h) => h.id === formId)
  const chosen = habits.find((h) => h.id === params.get('habito'))
  const shown = chosen ?? (phone ? undefined : habits[0])
  const close = () => setParams({}, { replace: true })

  // O que acabou de nascer recebe o foco assim que aparece: o próximo passo é marcar.
  const born = habits.some((h) => h.id === fresh)
  useEffect(() => {
    if (!born || !fresh) return
    const row = document.querySelector(`[data-habit="${CSS.escape(fresh)}"]`)
    const mark = row?.querySelector<HTMLElement>('[data-now]') ?? row?.querySelector('button')
    mark?.focus({ preventScroll: true })
  }, [born, fresh])

  const clear = useCallback(() => setParams({}, { replace: true }), [setParams])
  const creating = {
    overview,
    phone,
    focus: formId === 'novo',
    onFocused: clear,
    onCreated: (id: string) => {
      setFresh(id)
      if (!phone) setParams({ habito: id }, { replace: true })
    },
  }

  return (
    <>
      <header className="flex min-h-[46px] items-center gap-3 px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Hábitos
        </h1>
      </header>
      <WorkspaceFilter className="lg:hidden" />
      {overview.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar os hábitos"
            description="O que você já marcou está salvo. Confira a conexão e tente de novo."
            onRetry={overview.refetch}
          />
        </Pane>
      ) : overview.isPending ? (
        <Loading overview={overview} phone={phone} />
      ) : (
        <div
          className={cn(
            'grid gap-3.5 md:gap-5 min-[73.75rem]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]',
            !habits.length && 'items-start',
          )}
        >
          {habits.length ? (
            <>
              <Today
                overview={overview}
                phone={phone}
                fresh={fresh}
                selected={shown?.id}
                creating={creating}
              />
              {!phone && shown ? (
                <Pane aria-label={`Detalhes de ${shown.name}`}>
                  <HabitDetails
                    habit={shown}
                    overview={overview}
                    weeks={WEEKS}
                    onEdit={() => setParams({ editar: shown.id })}
                  />
                </Pane>
              ) : null}
            </>
          ) : (
            <FirstHabit
              {...creating}
              space={all.data?.some((h) => !h.deleted_at) ? workspace?.name : undefined}
            />
          )}
          <Goals overview={overview} />
        </div>
      )}
      {phone && chosen ? (
        <Sheet low open onClose={close} label={chosen.name}>
          <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[26px] px-[18px] pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] glass-strong *:shrink-0">
            <HabitDetails
              habit={chosen}
              overview={overview}
              weeks={WEEKS_PHONE}
              onEdit={() => setParams({ editar: chosen.id }, { replace: true })}
              onClose={close}
            />
          </div>
        </Sheet>
      ) : null}
      {editing ? (
        <HabitForm
          key={editing.id}
          habit={editing}
          overview={overview}
          onClose={() => setParams(phone ? {} : { habito: editing.id }, { replace: true })}
        />
      ) : null}
    </>
  )
}

function Today({
  overview,
  phone,
  fresh,
  selected,
  creating,
}: {
  overview: HabitOverview
  phone: boolean
  fresh: string | null
  selected: string | undefined
  creating: React.ComponentProps<typeof NewHabit>
}) {
  const { today } = overview
  const [, setParams] = useSearchParams()
  const marking = useMarking(overview)
  const [picked, setPicked] = useState({ day: today, on: today })
  // Virou o dia com a tela aberta: volta para hoje.
  const day = phone && picked.on === today ? picked.day : today

  return (
    <Pane aria-label="Hoje" className={cn(TODAY_PANE, 'min-[73.75rem]:col-span-2')}>
      <Score overview={overview} day={day} />
      {phone ? (
        <Days
          overview={overview}
          marking={marking}
          day={day}
          fresh={fresh}
          onDay={(next) => setPicked({ day: next, on: today })}
          onSelect={(id) => setParams({ habito: id })}
        />
      ) : (
        <Ropes
          overview={overview}
          marking={marking}
          selected={selected}
          fresh={fresh}
          onSelect={(id) => setParams({ habito: id }, { replace: true })}
        />
      )}
      <NewHabit {...creating} />
    </Pane>
  )
}

/** Os dias já aparecem. Só as cordas esperam. */
function Loading({ overview, phone }: { overview: HabitOverview; phone: boolean }) {
  const { today, weekStart } = overview
  return (
    <div aria-busy="true" className="grid gap-3.5 md:gap-5">
      <span className="sr-only">Carregando hábitos</span>
      <Pane as="div" className={TODAY_PANE}>
        <div className="flex min-h-[50px] items-center gap-5 md:min-h-[62px]">
          <Skeleton className="h-[46px] w-28 md:h-[58px] md:w-36" />
          <Skeleton className="h-5 w-40" />
        </div>
        {phone ? (
          <>
            <DayStrip overview={{ ...overview, habits: [] }} day={today} />
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3.5 border-t border-divider px-1 py-[11px]">
                <div className="flex flex-1 flex-col gap-2.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-2.5 w-44 rounded-full!" />
                </div>
                <Skeleton className="size-[58px] rounded-full!" />
              </div>
            ))}
          </>
        ) : (
          <RopesLoading today={today} weekStart={weekStart} />
        )}
      </Pane>
    </div>
  )
}
