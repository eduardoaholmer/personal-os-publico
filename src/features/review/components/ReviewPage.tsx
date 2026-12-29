import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { ErrorState, isCalm, Pane, Skeleton } from '@/components/ui'
import { BackupReminder } from '@/features/backup'
import { GoogleBanner } from '@/features/calendar'
import { useCaptureStore } from '@/features/capture'
import { OpenDecisions } from '@/features/projects'
import { WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { addDays } from '@/lib/dates'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { fly } from '../fly'
import { type Review, useReview } from '../hooks'
import { bestDay, bestWords, suggestedWeek, weekLabel } from '../logic'
import { useDecide } from '../useDecide'
import { useSlipDrag } from '../useSlipDrag'
import { AllLate } from './AllLate'
import { ComingWeek } from './ComingWeek'
import { Decided, Decision, FirstWeek, MAIN } from './Decision'
import { Numbers } from './Numbers'
import { DayName, rowClass, ZoneHeader } from './parts'
import { PastWeek } from './PastWeek'
import { WeekLine } from './WeekLine'

/** A partir daqui cabem as três colunas, com a barra lateral. */
const WIDE = '(min-width: 1180px)'

/**
 * Revisão da semana: de um lado a que acabou, do outro a que vem e, no meio, o que falta decidir. Tudo
 * aqui é registro de outro módulo; só a linha da semana nasce nesta tela, como anotação.
 */
export function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const review = useReview(params.get('semana'))
  const { today, weekStart } = review

  function goTo(week: string) {
    setParams(
      (next) => {
        if (week === suggestedWeek(today, weekStart)) next.delete('semana')
        else next.set('semana', week)
        return next
      },
      { replace: true },
    )
  }

  return (
    <>
      <header className="flex min-h-[46px] items-center gap-3 px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Revisão
        </h1>
      </header>
      <WorkspaceFilter className="lg:hidden" />
      {review.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para montar a revisão"
            description="Seus dados estão salvos. Confira a conexão e tente de novo."
            onRetry={review.refetch}
          />
        </Pane>
      ) : review.isPending ? (
        <Loading review={review} />
      ) : (
        <Weeks review={review} onWeek={goTo} />
      )}
    </>
  )
}

function Weeks({ review, onWeek }: { review: Review; onWeek: (week: string) => void }) {
  const { today, timeZone, now, coming, reviewed, back, calendar } = review
  const wide = useMediaQuery(WIDE)
  const phone = !useMediaQuery('(min-width: 768px)')
  const openCapture = useCaptureStore((s) => s.openCapture)
  const decide = useDecide(review)
  const refocus = useFocusKeeper()
  const [all, setAll] = useState(false)
  const allFrom = useRef<HTMLElement | null>(null)
  const slip = useRef<HTMLDivElement>(null)
  const weeks = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLTextAreaElement>(null)
  const [moved, setMoved] = useState(false)

  const item = decide.queue[0]
  const loads = coming.map(({ day, list }) => ({ day, load: list.length }))
  const best = bestDay(loads, item, now, timeZone)
  const why = best ? bestWords(loads, best, today) : null

  /** O foco fica onde está; se o que o tinha sair da tela, vai para o botão branco. */
  function act(run: () => void) {
    run()
    setMoved(true)
    refocus(MAIN)
  }

  function pass(day: string) {
    if (!item) return
    // No celular é o botão do dia, que está à vista; a semana inteira vem depois dele.
    const target = weeks.current?.querySelector<HTMLElement>(`[data-drop="${day}"]`)
    act(() => {
      if (decide.pass(item, day)) fly(slip.current, target ?? null)
    })
  }

  const drag = useSlipDrag(slip, (day) => {
    pass(day)
    focusMain()
  })

  // De 1 a 7: passa para aquele dia da semana que vem.
  const passByKey = useRef<(n: number) => boolean>(() => false)
  useEffect(() => {
    passByKey.current = (n) => {
      const day = coming[n - 1]
      if (!item || !day || day.over) return false
      pass(day.day)
      return true
    }
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (!/^[1-7]$/.test(event.key) || document.querySelector('dialog[open]')) return
      const at = event.target
      if (at instanceof HTMLElement && (at.isContentEditable || at.matches('input, textarea, select'))) return
      if (passByKey.current(Number(event.key))) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const zone = phone ? 'pane px-4 pt-3.5 pb-2.5' : ''
  const middle = cn(
    phone ? 'pane px-4 pt-3.5 pb-2.5 well-pane' : 'relative rounded-[22px] px-[18px] pt-3.5 pb-2.5 well',
    !phone && (wide ? '-my-1' : 'col-span-2'),
  )
  const past = (
    <PastWeek
      key="passada"
      review={review}
      current={decide.fitting ? undefined : item?.key}
      onWeek={(steps) => onWeek(addDays(reviewed, (back - steps) * 7))}
      className={zone}
    />
  )
  const decision =
    item && best && why ? (
      <Decision
        key="decidir"
        review={review}
        decide={decide}
        best={best}
        why={why.note}
        phone={phone}
        moved={moved}
        dragging={drag.dragging}
        over={drag.over}
        slip={slip}
        onGrab={drag.start}
        onPass={pass}
        onAll={(button) => {
          allFrom.current = button
          setAll(true)
        }}
        onAct={(run) => {
          act(run)
          focusMain()
        }}
        className={middle}
      />
    ) : review.empty ? (
      <FirstWeek
        key="decidir"
        space={review.space?.name}
        onCreate={openCapture}
        className={cn(middle, 'py-[18px]!')}
      />
    ) : (
      <Decided
        key="decidir"
        review={review}
        offer={decide.offer}
        written={Boolean(review.lines.note?.content.trim())}
        onWrite={() => {
          line.current?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'auto' : 'smooth' })
          line.current?.focus({ preventScroll: true })
        }}
        onFit={() => act(decide.fit)}
        className={cn(middle, 'py-[18px]!')}
      />
    )
  const next = (
    <ComingWeek
      key="proxima"
      review={review}
      best={best}
      why={why?.tag}
      over={drag.over}
      landed={decide.landed}
      onPass={item ? pass : null}
      className={zone}
    />
  )

  return (
    <>
      <GoogleBanner google={calendar.google} timeZone={timeZone} />
      <div
        ref={weeks}
        className={
          phone
            ? 'flex flex-col gap-3.5'
            : cn(
                'pane grid p-[18px] pl-5',
                wide
                  ? 'grid-cols-[minmax(0,1fr)_minmax(280px,310px)_minmax(0,1.2fr)] gap-5 min-[83.1875rem]:grid-cols-[minmax(0,1fr)_minmax(300px,344px)_minmax(0,1.32fr)] min-[83.1875rem]:gap-[26px]'
                  : 'grid-cols-2 gap-x-7 gap-y-5',
              )
        }
      >
        {/* No computador, na ordem do tempo. Em telas menores, o que falta decidir vem antes. */}
        {wide ? [past, decision, next] : [decision, next, phone && review.empty ? null : past]}
      </div>
      <OpenDecisions today={today} inSpace={calendar.sources.inScope} />
      <Numbers review={review} />
      <BackupReminder />
      <WeekLine
        review={review}
        field={line}
        onWeek={(week) => {
          onWeek(week)
          weeks.current?.scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' })
        }}
      />
      <AllLate
        open={all && !decide.fitting && decide.queue.length > 0}
        onClose={() => setAll(false)}
        anchor={allFrom}
        review={review}
        queue={decide.queue}
        best={best}
        onPull={(chosen) => {
          setAll(false)
          act(() => decide.pull(chosen))
        }}
        onPassAll={(day) => {
          setAll(false)
          act(() => decide.passAll(day))
        }}
      />
    </>
  )
}

const focusMain = () => document.querySelector<HTMLElement>(MAIN)?.focus({ preventScroll: true })

/** Os sete dias de cada lado já aparecem. Só o conteúdo espera. */
function Loading({ review }: { review: Review }) {
  const { reviewed, planned, today } = review
  const side = (week: string) => (
    <div className="flex min-w-0 flex-col gap-1.5 max-md:pane max-md:px-4 max-md:pt-3.5 max-md:pb-2.5">
      <ZoneHeader title={weekLabel(week)} />
      {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((day) => (
        <div key={day} className="flex flex-1 border-t border-divider">
          <div className={rowClass}>
            <DayName day={day} today={today} />
            <Skeleton className="h-2 w-16" />
          </div>
        </div>
      ))}
    </div>
  )
  return (
    <div aria-busy="true">
      <span className="sr-only">Montando a revisão</span>
      <div className="flex flex-col gap-3.5 md:pane md:grid md:grid-cols-2 md:gap-x-7 md:gap-y-5 md:p-[18px] md:pl-5 min-[73.75rem]:grid-cols-[minmax(0,1fr)_minmax(280px,310px)_minmax(0,1.2fr)] min-[73.75rem]:gap-5">
        <div className="flex flex-col gap-3.5 rounded-[22px] px-[18px] py-3.5 well max-md:order-first md:max-[73.74rem]:order-first md:max-[73.74rem]:col-span-2 min-[73.75rem]:order-2">
          <Skeleton className="h-[54px] w-40" />
          <Skeleton className="min-h-[172px] flex-1 rounded-widget!" />
          <Skeleton className="h-[50px] rounded-full!" />
          <Skeleton className="h-14" />
        </div>
        {side(reviewed)}
        <div className="contents min-[73.75rem]:[&>*]:order-3">{side(planned)}</div>
      </div>
    </div>
  )
}
