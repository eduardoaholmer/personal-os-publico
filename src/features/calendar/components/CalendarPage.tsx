import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import {
  type Anchor,
  Button,
  ErrorState,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  Pane,
  Popover,
  Segmented,
  useToastStore,
} from '@/components/ui'
import { preferencesOf, useProfile, useTimeZone, useWeekStart } from '@/features/profile'
import { useProjectOptions } from '@/features/projects'
import { dueDay, type Task, TaskDetailsDialog, useTaskMutations } from '@/features/tasks'
import { colorOf, useActiveWorkspaces, useWorkspaceFilter, WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { addDays, localDateKey, localParts, relativeDayLong, weekdayShort, zonedToUtc } from '@/lib/dates'
import { useOnline } from '@/lib/sync/useOnline'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'

import { type Board, BoardContext } from '../board'
import { type Clock, conflictsOf, dayWindowOf, gapsOf, nextSlots, sixWeeks, startIn } from '../free'
import { useGoogleCalendars } from '../google'
import { useCalendarSources } from '../hooks'
import { type DayChip, itemsForDay, TASK_MINUTES, type TimedItem, waitingTasks } from '../items'
import { spanOf } from '../labels'
import { dayToOpen, occurrenceOn } from '../series'
import { useMoves } from '../useMoves'
import { HOUR_PX, monthGrid, monthStart, type Span, weekDays } from '../week'
import { capital, dayName, freeText, monthName, phraseOf, weekTitle } from '../words'
import { CalendarDnd } from './CalendarDnd'
import { CardFoot, CardTitle, footAction } from './CardFoot'
import { DayTimeline } from './DayTimeline'
import { EventCard } from './EventCard'
import { FreeTime } from './FreeTime'
import { GoogleBanner } from './GoogleBanner'
import { GoogleCard } from './GoogleEventDetails'
import { MonthGrid } from './MonthGrid'
import { FitTasks, TaskCard } from './TaskCard'
import { TrayList } from './Tray'
import { WeekGrid } from './WeekGrid'

/** O dia do endereço pode vir torto de um link antigo ou digitado. */
const isDay = (day: string | null): day is string =>
  day !== null && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day))
/** Até onde procurar um horário para uma tarefa. */
const AHEAD = 14
/** Quantas tarefas o cartão de evento novo oferece no lugar. */
const FIT = 4

type Readable = Extract<TimedItem | DayChip, { kind: 'google' | 'milestone' }>
type Params = Record<string, string | null>
const CLOSED: Params = {
  novo: null,
  hora: null,
  evento: null,
  ocorrencia: null,
  tarefa: null,
  painel: null,
}

const clearToasts = () => useToastStore.setState({ toasts: [] })

/** O Google lê por instantes: do começo do primeiro dia ao fim do último. */
function useRange(from: string, to: string, timeZone: string) {
  return useMemo(
    () => ({
      from: zonedToUtc(from, '00:00', timeZone).toISOString(),
      to: zonedToUtc(addDays(to, 1), '00:00', timeZone).toISOString(),
    }),
    [from, timeZone, to],
  )
}

/** Tela Calendário: horas livres, seis semanas, a semana com o dia escolhido e "Para encaixar". */
export function CalendarPage() {
  const timeZone = useTimeZone()
  const profile = useProfile()
  const weekStart = useWeekStart()
  const chosen = preferencesOf(profile.data).day_window
  const dayWindow = useMemo(() => dayWindowOf(chosen), [chosen])
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const { hour, minute } = localParts(now, timeZone)
  const clock = useMemo<Clock>(() => ({ today, minutes: hour * 60 + minute }), [hour, minute, today])
  const online = useOnline()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const wide = useMediaQuery('(min-width: 1024px)')
  const requested = params.get('dia')
  const focus = isDay(requested) ? requested : today
  const month = params.get('visao') === 'mes'

  // Os dias da tela: as seis semanas da faixa ou as seis linhas do mês.
  const days = useMemo(
    () => (month ? monthGrid(focus, weekStart) : sixWeeks(today, weekStart, focus)).flat(),
    [focus, month, today, weekStart],
  )
  const horizon = addDays(today, AHEAD)
  const covered = (days[0] ?? today) <= today && horizon <= (days.at(-1) ?? today)
  const shownRange = useRange(days[0] ?? today, days.at(-1) ?? today, timeZone)
  const nearRange = useRange(today, horizon, timeZone)
  const { sources, isPending, isError, refetch, google } = useCalendarSources(
    shownRange,
    covered ? undefined : nearRange,
  )
  const items = useMemo(() => days.map((day) => itemsForDay(day, sources)), [days, sources])
  const itemsOn = (day: string) => items.find((d) => d.day === day) ?? itemsForDay(day, sources)
  const week = useMemo(() => {
    const keys = new Set(weekDays(focus, weekStart))
    return items.filter((d) => keys.has(d.day))
  }, [focus, items, weekStart])
  const waiting = useMemo(
    () => waitingTasks(sources.tasks, sources.inScope, today, timeZone),
    [sources, timeZone, today],
  )

  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const projects = useProjectOptions()
  const calendars = useGoogleCalendars(google.enabled)
  const mutations = useTaskMutations()
  const moves = useMoves(today, timeZone)
  /** O do Google e o marco só se leem: não têm endereço próprio. */
  const [reading, setReading] = useState<{ item: Readable; day: string } | null>(null)

  /** Abrir e fechar cartões não vira um passo do histórico; trocar de visão, sim. */
  function go(changes: Params, replace = true) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes))
          if (value === null) next.delete(key)
          else next.set(key, value)
        return next
      },
      { replace },
    )
  }
  const focusDay = (day: string) => go({ dia: day === today ? null : day, visao: null }, !month)

  /** Onde "+ Evento" começa: no primeiro vão do dia ou às 9h. */
  function firstSlot(day: string) {
    const [gap] = gapsOf(itemsOn(day), clock, dayWindow)
    return gap ? startIn(gap) : 9 * 60
  }
  function create(day: string, minutes: number) {
    clearToasts()
    go({ ...CLOSED, dia: day, novo: '1', hora: String(minutes) })
  }
  function openTask(task: Task) {
    clearToasts()
    go({ ...CLOSED, tarefa: task.id })
  }
  function open(item: TimedItem | DayChip) {
    clearToasts()
    if (item.kind === 'task') openTask(item.task)
    else if (item.kind === 'event')
      go({
        ...CLOSED,
        evento: item.event.id,
        ocorrencia: item.event.recurrence ? item.occurrence : null,
      })
    else
      setReading({
        item,
        day: item.kind === 'milestone' ? (item.milestone.due_on ?? focus) : googleDay(item),
      })
  }
  const googleDay = (item: Extract<Readable, { kind: 'google' }>) =>
    item.google.allDay ? item.google.start : localDateKey(new Date(item.google.start), timeZone)

  const board: Board = {
    clock,
    window: dayWindow,
    timeZone,
    paint: (id) => {
      const space = id ? active.find((w) => w.id === id) : undefined
      return space ? colorOf(space.color).css : 'var(--text-3)'
    },
    open,
    openTask,
    toggle: (task, done) => (done ? mutations.complete(task, timeZone) : mutations.reopen(task)),
    create,
    focusDay,
  }

  /* ---------- O cartão aberto ---------- */

  const eventId = params.get('evento')
  const saved = eventId ? sources.events.find((e) => e.id === eventId && !e.deleted_at) : undefined
  // Numa série, a ocorrência clicada; vindo de um link, a do dia pedido ou a próxima.
  const occurrence = saved ? dayToOpen(saved, [params.get('ocorrencia'), requested], today, timeZone) : ''
  const taskId = params.get('tarefa')
  const task = taskId ? sources.tasks.find((t) => t.id === taskId && !t.deleted_at) : undefined
  const detailed = params.get('painel') === '1'
  // Sem os espaços carregados, o evento nasceria sem espaço.
  const creating = params.get('novo') === '1' && active.length > 0 && !isPending
  const hora = Number(params.get('hora') ?? NaN)
  const slot = Number.isInteger(hora) && hora >= 0 && hora < 1440 ? hora : creating ? firstSlot(focus) : 0

  /** `day`: onde ficou o que se acabou de marcar. A agenda vai até lá se ele não estiver à vista. */
  function close(day?: string, find?: string) {
    const seen = day === undefined || (wide ? weekDays(focus, weekStart).includes(day) : day === focus)
    setReading(null)
    go({ ...CLOSED, ...(seen ? {} : { dia: day === today ? null : day, visao: null }) })
    if (find) focusItem(find)
  }

  /** O que já está marcado nesse horário, para o cartão avisar. */
  function clashWith(day: string, span: Span, self?: string): string | null {
    const [hit] = conflictsOf(span, itemsOn(day).timed, self)
    return hit ? `${hit.title}, ${spanOf(hit, timeZone)}` : null
  }

  function fitting(day: string): Task[] {
    const sameDay = itemsOn(day).chips.flatMap((c) =>
      c.kind === 'task' && !c.done && day >= today ? c.task : [],
    )
    const rank = (t: Task) => dueDay(t, timeZone) ?? '9999'
    return [...waiting, ...sameDay].sort((a, b) => rank(a).localeCompare(rank(b))).slice(0, FIT)
  }

  const spaceOf = (id: string, prefix: string) => {
    const space = active.find((w) => w.id === id)
    return (
      <>
        <i
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full"
          style={{ background: board.paint(id) }}
        />
        <span className="truncate">
          <span className="sr-only">{prefix},</span> {space?.name ?? 'Sem espaço'}
        </span>
      </>
    )
  }

  let card: {
    id: string
    title: ReactNode
    body: ReactNode
    find: () => ReturnType<typeof boxOfItem>
  } | null = null
  if (saved) {
    const key = saved.recurrence ? `event:${saved.id}:${occurrence}` : `event:${saved.id}`
    const shown = occurrenceOn(saved, occurrence, timeZone)
    card = {
      // O endereço, e não a regra: passar a repetir não troca o cartão que está aberto.
      id: `evento:${saved.id}:${params.get('ocorrencia') ?? ''}`,
      title: spaceOf(saved.workspace_id, 'Editar evento'),
      find: () => boxOfItem(key) ?? boxOfItem(`event:${saved.id}`),
      body: (
        <EventCard
          event={shown}
          series={saved.recurrence ? { event: saved, day: occurrence } : undefined}
          initial={{ day: occurrence }}
          clashWith={(day, span) => clashWith(day, span, key)}
          onClose={close}
        />
      ),
    }
  } else if (creating) {
    const gap = gapsOf(itemsOn(focus), clock, dayWindow).find((g) => g.start <= slot && slot < g.end)
    card = {
      id: `novo:${focus}:${params.get('hora') ?? ''}`,
      title: gap ? `Novo evento, ${freeText(gap.end - gap.start)}` : 'Novo evento',
      find: () => boxOfSlot(focus, slot),
      body: (
        <EventCard
          initial={{
            day: focus,
            minutes: slot,
            duration: gap ? Math.min(60, Math.max(15, gap.end - slot)) : 60,
          }}
          clashWith={(day, span) => clashWith(day, span)}
          fit={(day, minutes) => (
            <FitTasks
              tasks={fitting(day)}
              at={{ day, minutes }}
              onFit={(fitted) => {
                moves.moveTask(fitted, day, minutes)
                close(day, `task:${fitted.id}`)
              }}
            />
          )}
          onClose={close}
        />
      ),
    }
  } else if (task && !detailed) {
    card = {
      id: `tarefa:${task.id}`,
      title: spaceOf(task.workspace_id, 'Tarefa'),
      find: () => boxOfItem(`task:${task.id}`),
      body: (
        <TaskCard
          task={task}
          slots={nextSlots(
            Array.from({ length: AHEAD }, (_, i) => itemsOn(addDays(today, i))),
            clock,
            dayWindow,
            TASK_MINUTES,
            4,
          )}
          onMove={(day, minutes) => {
            moves.moveTask(task, day, minutes)
            close(day, `task:${task.id}`)
          }}
          onUntime={(day) => {
            moves.untimeTask(task, day)
            close(undefined, `task:${task.id}`)
          }}
          onDetails={() => go({ painel: '1' })}
          onClose={() => close(undefined, `task:${task.id}`)}
        />
      ),
    }
  } else if (reading) {
    const { item, day } = reading
    const timed = 'startsAt' in item ? item : null
    const clash = timed && day >= today ? clashWith(day, timed, timed.key) : null
    card = {
      id: item.key,
      title:
        item.kind === 'google' ? (
          <>
            <i aria-hidden="true" className="size-2 shrink-0 rounded-full bg-fg-3" />
            Google Agenda
          </>
        ) : (
          'Marco do projeto'
        ),
      find: () => boxOfItem(item.key),
      body:
        item.kind === 'google' ? (
          <GoogleCard event={item.google} calendars={calendars.data ?? []} today={today} timeZone={timeZone}>
            {clash ? (
              <p className="m-0 text-[13.5px] font-medium text-warning-fg">! Bate com {clash}</p>
            ) : null}
          </GoogleCard>
        ) : (
          <div className="flex flex-col gap-3">
            <CardTitle>{item.title}</CardTitle>
            <p className="m-0 text-[13.5px] text-fg-2">
              {item.projectName}. {item.done ? '✓ Concluído' : `Prazo ${dayName(day, today)}`}
            </p>
            <CardFoot>
              <button
                type="button"
                className={footAction}
                onClick={() => void navigate(`/projetos/${item.milestone.project_id}`)}
              >
                Abrir o projeto
              </button>
            </CardFoot>
          </div>
        ),
    }
  }

  const cardId = card?.id ?? null
  const find = card?.find
  const anchor = useMemo<Anchor>(
    () => ({
      get current() {
        const box = find?.() ?? null
        return box && { getBoundingClientRect: () => box }
      },
    }),
    // O lugar se mede na hora; o que muda o cartão é o que ele mostra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cardId],
  )

  // Um link abre direto num item: ele pode estar fora da parte à vista da grade.
  useEffect(() => {
    if (!cardId || !wide || isPending) return
    const box = anchor.current?.getBoundingClientRect()
    if (!box || (box.top > 160 && box.top < window.innerHeight - 160)) return
    window.scrollBy({ top: box.top - window.innerHeight / 3 })
  }, [anchor, cardId, isPending, wide])

  /* ---------- A tela ---------- */

  const nothing =
    google.known &&
    !google.connected &&
    !sources.events.some((e) => !e.deleted_at) &&
    !sources.tasks.some((t) => t.due_at && !t.deleted_at) &&
    !sources.milestones.some((m) => m.due_on && !m.deleted_at)
  const phrase = phraseOf({
    day: itemsOn(focus),
    tomorrow: itemsOn(addDays(today, 1)),
    clock,
    window: dayWindow,
    empty: nothing,
  })
  const { events: read } = google
  const unread =
    google.connected && !workspace && (google.revoked || (!read.data && (read.isError || !online)))
  const caveat = workspace
    ? `Contando só ${workspace.name}.`
    : unread
      ? 'Sem contar o Google.'
      : google.enabled && read.isPending
        ? 'Lendo o Google…'
        : read.data?.partial
          ? 'Faltam algumas agendas do Google.'
          : undefined

  const [title, aside] = month
    ? [capital(monthName(focus)), focus.slice(0, 4)]
    : wide
      ? weekTitle(week[0]?.day ?? focus, week.at(-1)?.day ?? focus, today)
      : focus === today
        ? ['Hoje', `${weekdayShort(focus)}, ${relativeDayLong(focus, today).split(', ')[1] ?? ''}`]
        : [capital(dayName(focus, today)), monthName(focus)]

  function step(direction: -1 | 1) {
    if (month) return go({ dia: monthStart(focus, direction) })
    const [first = focus] = weekDays(addDays(focus, direction * 7), weekStart)
    openWeek(weekDays(first, weekStart))
  }
  /** Na semana de hoje, hoje; nas outras, o primeiro dia. */
  function openWeek(keys: string[]) {
    focusDay(keys.includes(today) ? today : (keys[0] ?? today))
  }
  const steps = month
    ? (['Mês anterior', 'Próximo mês'] as const)
    : (['Semana anterior', 'Próxima semana'] as const)

  const arrows = (
    <span className="flex gap-1.5">
      <Button variant="icon" aria-label={steps[0]} onClick={() => step(-1)}>
        <IconChevronLeft />
      </Button>
      <Button variant="icon" aria-label={steps[1]} onClick={() => step(1)}>
        <IconChevronRight />
      </Button>
    </span>
  )

  return (
    <BoardContext value={board}>
      <header className="flex flex-wrap items-center gap-2 px-1 pt-1.5 lg:gap-2.5">
        <h1
          className={cn(
            'm-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px] lg:text-[28px] xl:text-[36px]',
            month || wide ? 'flex-1' : 'flex-[1_0_100%]',
          )}
        >
          {title} <span className="font-medium whitespace-nowrap text-fg-3">{aside}</span>
        </h1>
        {/* No celular, os dias passam de lado; só o mês precisa das setas, ao lado do nome dele. */}
        {month && !wide ? arrows : null}
        <Segmented
          aria-label="Visão do calendário"
          className="*:min-h-[38px]! max-lg:mr-auto"
          value={month ? 'mes' : 'semana'}
          onChange={(view) => go({ visao: view === 'mes' ? 'mes' : null }, false)}
          options={[
            { value: 'semana', label: wide ? 'Semana' : 'Dia' },
            { value: 'mes', label: 'Mês' },
          ]}
        />
        {wide ? arrows : null}
        {wide || focus !== today ? (
          <Button variant="glass" onClick={() => go({ dia: null })}>
            Hoje
          </Button>
        ) : null}
        <Button
          variant="glass"
          aria-label="Novo evento"
          disabled={isPending || isError}
          onClick={() => create(focus, firstSlot(focus))}
        >
          <IconPlus size={16} />
          Evento
        </Button>
      </header>
      <WorkspaceFilter className="lg:hidden" />
      <GoogleBanner google={google} timeZone={timeZone} />

      {isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar a agenda"
            description="Confira a conexão e tente de novo."
            onRetry={refetch}
          />
        </Pane>
      ) : (
        <div
          className="flex flex-col gap-3.5 md:gap-5"
          aria-busy={isPending}
          aria-label={isPending ? 'Carregando agenda' : undefined}
          role={isPending ? 'group' : undefined}
        >
          {month ? (
            <MonthGrid days={items} month={focus.slice(0, 7)} loading={isPending} />
          ) : (
            <>
              <FreeTime
                days={items}
                focus={focus}
                phrase={phrase}
                caveat={caveat}
                wide={wide}
                loading={isPending}
                onWeek={openWeek}
              />
              {nothing && !isPending ? (
                <First
                  onConnect={() => void navigate('/preferencias')}
                  onCreate={() => create(focus, firstSlot(focus))}
                />
              ) : null}
              {wide ? (
                <CalendarDnd today={today} timeZone={timeZone} onDrag={clearToasts}>
                  <WeekGrid week={week} focus={focus} spaces={active} waiting={waiting} loading={isPending} />
                </CalendarDnd>
              ) : (
                <div className="grid items-start gap-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,0.62fr)]">
                  <DayTimeline day={itemsOn(focus)} loading={isPending} />
                  {isPending ? null : <TrayList tasks={waiting} />}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <Popover
        open={card !== null && !isError}
        onClose={() => {
          if (card) close()
        }}
        title={card?.title}
        anchor={anchor}
        beside
        quiet
        place={placeOfCard(saved, task)}
      >
        <div key={cardId}>{card?.body}</div>
      </Popover>
      <TaskDetailsDialog
        taskId={detailed ? taskId : null}
        onClose={() => go({ painel: null, tarefa: null })}
        projects={projects}
      />
    </BoardContext>
  )
}

/** Mudou de horário no cartão: ele vai junto com o bloco. */
const placeOfCard = (
  event: { starts_at: string | null; ends_at: string | null; starts_on: string | null } | undefined,
  task: Task | undefined,
) => [event?.starts_at, event?.starts_on, event?.ends_at, task?.due_at].join()

/** A primeira vez: não há nada marcado em lugar nenhum. */
const First = ({ onConnect, onCreate }: { onConnect: () => void; onCreate: () => void }) => (
  <Pane aria-label="Primeiro evento" className="gap-3.5! py-6! md:p-[30px]!">
    <h2 className="m-0 font-display text-[23px] leading-tight font-semibold tracking-[-0.03em] md:text-[26px]">
      Comece pelo que já está marcado
    </h2>
    <p className="m-0 text-[15px] text-fg-2">
      Conecte o Google Agenda e seus eventos aparecem aqui. Se preferir, crie o primeiro na mão.
    </p>
    <div className="mt-1.5 flex flex-wrap gap-2.5">
      <Button onClick={onConnect}>Conectar o Google Agenda</Button>
      <Button variant="glass" onClick={onCreate}>
        Criar um evento
      </Button>
    </div>
  </Pane>
)

/* ---------- Onde as coisas estão na tela ---------- */

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

/** O item com esta chave; numa série, qualquer ocorrência à vista serve de último recurso. */
const nodeOf = (key: string) =>
  document.querySelector<HTMLElement>(`[data-item="${CSS.escape(key)}"]`) ??
  document.querySelector<HTMLElement>(`[data-item^="${CSS.escape(key)}:"]`)

const boxOfItem = (key: string): Box | null => nodeOf(key)?.getBoundingClientRect() ?? null

/** Um horário vazio na coluna do dia. */
function boxOfSlot(day: string, minutes: number): Box | null {
  const column = document.querySelector<HTMLElement>(`[data-column="${CSS.escape(day)}"]`)
  if (!column) return null
  const { left, right, top } = column.getBoundingClientRect()
  const y = top + ((minutes - Number(column.dataset.from) * 60) / 60) * HOUR_PX
  return { left, right, top: y, bottom: y + HOUR_PX }
}

/**
 * Quem abriu o cartão pode sair da tela com a mudança (o vão que virou evento, a tarefa que saiu da
 * bandeja). Aí o foco vai para o item no lugar novo; se ficou em outro controle, ninguém mexe nele.
 */
function focusItem(key: string) {
  let left = 12
  const timer = window.setInterval(() => {
    if (document.activeElement === document.body)
      nodeOf(key)?.querySelector<HTMLElement>('[data-open]')?.focus({ preventScroll: true })
    // Enquanto o cartão se fecha, o resto da tela não aceita foco: tenta de novo.
    const now = document.activeElement
    if ((now !== document.body && !now?.closest('dialog')) || --left === 0) window.clearInterval(timer)
  }, 60)
}
