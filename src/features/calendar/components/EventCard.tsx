import {
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  useContext,
  useId,
  useRef,
  useState,
} from 'react'

import {
  Button,
  fieldClass,
  PropInput,
  PropSelect,
  SaveIndicator,
  Segmented,
  Switch,
  toast,
} from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import { changeReminder, ReminderNotice, ReminderOptions, reminderValues } from '@/features/reminders'
import { CourseOptions, coursesFor } from '@/features/tasks'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { localDateKey, zonedToUtc } from '@/lib/dates'
import { clockText, spanText } from '@/lib/duration'
import { describeRule, recurrencePresets } from '@/lib/recurrence'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'
import { useOnLeave } from '@/lib/useOnLeave'

import {
  changedFields,
  type Draft,
  type DraftErrors,
  draftFrom,
  durationOf,
  fieldsOf,
  type Initial,
  minutesOf,
  savable,
  validate,
  withDuration,
  withEnd,
  withStart,
} from '../draft'
import { useEventMutations, useEventSaveState } from '../hooks'
import { changeSeries, removeFromSeries, ruleForDay, type Scope } from '../series'
import { type CalendarEvent } from '../types'
import { type Span } from '../week'
import { dayName } from '../words'

export type EventCardProps = {
  /** O evento com as datas da ocorrência aberta; sem ele, é um evento novo. */
  event?: CalendarEvent
  /** Quando faz parte de uma série: o registro dela e o dia da ocorrência. */
  series?: { event: CalendarEvent; day: string }
  initial: Initial
  /** Já abre com todas as opções. */
  full?: boolean
  /** O que já está marcado nesse horário: "Dentista, 10:00 a 11:00". */
  clashWith?: (day: string, span: Span) => string | null
  /** Em vez de um evento, uma tarefa que está esperando. */
  fit?: (day: string, minutes: number) => ReactNode
  /** Onde o evento ficou e a chave dele, para a agenda ir até lá. */
  onClose: (day?: string, key?: string) => void
}

/** Quem escreve ainda está no meio da palavra: guarda depois de uma pausa. */
const PAUSE = 700
const DURATIONS = [30, 60, 90, 120]

/**
 * Criar, ver e mudar um evento no mesmo cartão. Um evento avulso se guarda sozinho; numa série,
 * primeiro se escolhe a que vale a mudança, então ela tem "Salvar".
 */
export function EventCard({ event, series, initial, full = false, clashWith, fit, onClose }: EventCardProps) {
  const timeZone = useTimeZone()
  const now = useNow()
  const today = localDateKey(now, timeZone)
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const { create, update, remove, applySeries } = useEventMutations()
  // O que abriu o cartão: mudar o evento por aqui não troca o cartão no meio do caminho.
  const [opened] = useState({ event, series })
  const kind = opened.series ? 'series' : opened.event ? 'saved' : 'new'
  const save = useEventSaveState(opened.event?.id ?? '')
  const pointer = useMediaQuery('(pointer: fine)')

  const [draft, setDraft] = useState<Draft>(() =>
    draftFrom(event, initial, timeZone, workspace?.id ?? active[0]?.id ?? ''),
  )
  const [tried, setTried] = useState(false)
  const [scope, setScope] = useState<Scope>('this')
  const [more, setMore] = useState(full)
  /** Dia em que a regra foi escolhida: trocar o dia leva a regra junto. */
  const [ruleDay, setRuleDay] = useState(draft.day)
  const courses = coursesFor(useContext(CourseOptions), draft.courseId)

  const single = kind === 'series' && scope === 'this'
  const ready: Draft = {
    ...draft,
    recurrence: single ? null : ruleForDay(draft.recurrence, ruleDay, draft.day),
  }
  const found = validate(ready)
  const errors: DraftErrors = tried || kind === 'saved' ? found : {}

  /** O evento como está guardado e o que falta guardar. */
  const base = useRef(opened.event)
  const latest = useRef(ready)
  const timer = useRef(0)

  function flush() {
    window.clearTimeout(timer.current)
    if (kind !== 'saved' || !base.current) return
    const patch = savable(base.current, latest.current, timeZone)
    if (Object.keys(patch).length === 0) return
    base.current = { ...base.current, ...patch }
    update.mutate({ id: base.current.id, patch })
  }
  useOnLeave(flush)

  function change(next: Draft, day = ruleDay, pause = true) {
    latest.current = { ...next, recurrence: ruleForDay(next.recurrence, day, next.day) }
    setDraft(next)
    if (day !== ruleDay) setRuleDay(day)
    window.clearTimeout(timer.current)
    if (kind !== 'saved') return
    if (pause) timer.current = window.setTimeout(flush, PAUSE)
    else flush()
  }
  /** Uma escolha se guarda na hora. */
  const choose = (patch: Partial<Draft>) => change({ ...draft, ...patch }, ruleDay, false)

  const reminders = { remind_before: draft.remindBefore, remind_before_2: draft.remindBefore2 }
  function setReminder(slot: 1 | 2, chosen: string) {
    const next = changeReminder(reminders, slot, chosen)
    choose({ remindBefore: next.remind_before, remindBefore2: next.remind_before_2 })
  }

  /** Escolher o curso leva o espaço dele e dá nome ao evento, se ele ainda não tem um próprio. */
  function setCourse(id: string) {
    const course = courses.find((c) => c.id === id)
    const auto = courses.map((c) => `Estudar ${c.name}`)
    const free = !draft.title.trim() || auto.includes(draft.title)
    choose({
      courseId: course?.id ?? null,
      ...(course ? { workspaceId: course.workspace_id } : {}),
      ...(free && (course || kind === 'new') ? { title: course ? `Estudar ${course.name}` : '' } : {}),
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (kind === 'saved') return flush()
    setTried(true)
    if (Object.keys(found).length > 0) {
      if (found.until) setMore(true)
      return
    }
    const fields = fieldsOf(ready, timeZone)
    if (opened.series && opened.event) {
      const before = single ? { ...opened.event, recurrence: null, recurrence_until: null } : opened.event
      if (Object.keys(changedFields(before, fields)).length > 0)
        applySeries(
          opened.series.event,
          changeSeries(opened.series.event, opened.series.day, scope, fields, crypto.randomUUID(), timeZone),
          single ? 'Só este evento mudou' : 'Este e os próximos mudaram',
        )
    } else {
      const id = crypto.randomUUID()
      create.mutate({ id, ...fields })
      toast({
        message: `Marcado para ${dayName(ready.day, today)}${ready.allDay ? '' : `, ${clockText(minutesOf(ready.start))}`}`,
        detail: fields.title,
        actions: [
          {
            label: 'Desfazer',
            onClick: () => update.mutate({ id, patch: { deleted_at: new Date().toISOString() } }),
          },
        ],
      })
      return onClose(ready.day, `event:${id}`)
    }
    onClose(ready.day)
  }

  function erase() {
    window.clearTimeout(timer.current)
    base.current = undefined
    if (opened.series)
      applySeries(
        opened.series.event,
        removeFromSeries(opened.series.event, opened.series.day, scope, timeZone),
        single ? 'Só este evento foi excluído' : 'Este e os próximos foram excluídos',
      )
    else if (opened.event) remove(opened.event)
    onClose()
  }

  const timed = !draft.allDay && !found.day && !found.end
  const clash = timed
    ? clashWith?.(draft.day, {
        start: minutesOf(draft.start),
        end: minutesOf(draft.start) + durationOf(draft),
      })
    : null
  // O que já tem algo escrito aparece sem pedir; o resto fica atrás de "Mais opções".
  const rows = more || kind !== 'new'
  const extra = {
    allDay: more || draft.allDay,
    course: courses.length > 0 && (more || draft.courseId !== null),
    notes: more || draft.notes !== '',
  }
  const hiding = !extra.allDay || !extra.notes || (courses.length > 0 && !extra.course)
  const moreButton = hiding ? (
    <Button variant="text" className="px-2.5! text-fg-2!" onClick={() => setMore(true)}>
      Mais opções
    </Button>
  ) : null

  return (
    <form noValidate onSubmit={submit} onBlur={flush} className="flex flex-col gap-3.5">
      {kind === 'series' ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-[13px] text-fg-2">
            Repete: {describeRule(opened.series?.event.recurrence).toLocaleLowerCase('pt-BR')}. A mudança vale
            para:
          </p>
          <Segmented
            aria-label="Aplicar a"
            className="self-start"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'this', label: 'Só este' },
              { value: 'next', label: 'Este e os próximos' },
            ]}
          />
        </div>
      ) : null}

      <Title
        fresh={kind === 'new'}
        focus={kind === 'new' && pointer}
        value={draft.title}
        error={errors.title}
        onChange={(title) => change({ ...draft, title })}
      />

      <div
        className={cn(
          'grid gap-2',
          !draft.allDay && 'grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]',
        )}
      >
        <When
          label="Dia"
          type="date"
          value={draft.day}
          onChange={(e) => change({ ...draft, day: e.target.value })}
        />
        {draft.allDay ? null : (
          <>
            <When
              label="Começa"
              type="time"
              value={draft.start}
              onChange={(e) => change(withStart(draft, e.target.value))}
            />
            <When
              label="Termina"
              type="time"
              value={draft.end}
              onChange={(e) => change(withEnd(draft, e.target.value))}
            />
          </>
        )}
      </div>
      {errors.day || errors.end ? <Problem>{errors.day ?? errors.end}</Problem> : null}

      {draft.allDay ? null : (
        <div role="group" aria-label="Duração" className="flex flex-wrap gap-2">
          {DURATIONS.map((minutes) => {
            const on = durationOf(draft) === minutes
            return (
              <button
                key={minutes}
                type="button"
                aria-pressed={on}
                onClick={() => change(withDuration(draft, minutes), ruleDay, false)}
                className={cn(
                  'min-h-11 cursor-pointer rounded-full border px-[15px] text-[13.5px] font-medium focus-visible:shadow-focus',
                  on
                    ? 'border-link/60 bg-link/18 text-fg-1'
                    : 'border-line bg-fill text-fg-2 hover:bg-fill-active',
                )}
              >
                {spanText(minutes)}
              </button>
            )
          })}
        </div>
      )}
      {clash ? (
        <p
          role="status"
          className="m-0 rounded-card bg-warning/10 px-3.5 py-2.5 text-[13.5px] leading-snug font-medium text-warning-fg"
        >
          ! Bate com {clash}
        </p>
      ) : null}

      {rows ? (
        <div className="flex flex-col">
          <PropInput
            label="Local"
            value={draft.location}
            maxLength={500}
            placeholder="Adicionar"
            onChange={(e) => change({ ...draft, location: e.target.value })}
          />
          {single ? null : (
            <>
              <PropSelect
                label="Repete"
                value={ready.recurrence ?? ''}
                onChange={(e) => change({ ...draft, recurrence: e.target.value || null }, draft.day, false)}
              >
                <option value="">Não se repete</option>
                {(found.day ? [] : recurrencePresets(draft.day)).map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
                {ready.recurrence &&
                (found.day || !recurrencePresets(draft.day).some((p) => p.value === ready.recurrence)) ? (
                  <option value={ready.recurrence}>{describeRule(ready.recurrence)}</option>
                ) : null}
              </PropSelect>
              {ready.recurrence ? (
                <PropInput
                  label="Repetir até"
                  type="date"
                  value={draft.until}
                  error={errors.until}
                  onChange={(e) => change({ ...draft, until: e.target.value })}
                />
              ) : null}
            </>
          )}
          <PropSelect
            label="Lembrete"
            value={draft.remindBefore ?? ''}
            onChange={(e) => setReminder(1, e.target.value)}
          >
            <ReminderOptions reminders={reminders} slot={1} timed={!draft.allDay} />
          </PropSelect>
          {draft.remindBefore !== null ? (
            <>
              <PropSelect
                label="Segundo lembrete"
                value={draft.remindBefore2 ?? ''}
                onChange={(e) => setReminder(2, e.target.value)}
              >
                <ReminderOptions reminders={reminders} slot={2} timed={!draft.allDay} />
              </PropSelect>
              {found.day || (!draft.allDay && !draft.start) ? null : (
                <div className="pb-3">
                  <ReminderNotice
                    when={
                      draft.allDay
                        ? { day: draft.day }
                        : { at: zonedToUtc(draft.day, draft.start, timeZone).toISOString() }
                    }
                    before={reminderValues(reminders)}
                    repeats={ready.recurrence !== null}
                    timeZone={timeZone}
                    now={now}
                  />
                </div>
              )}
            </>
          ) : null}
          <PropSelect
            label="Espaço"
            value={draft.workspaceId}
            onChange={(e) => choose({ workspaceId: e.target.value })}
          >
            {active.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </PropSelect>
          {extra.course ? (
            <PropSelect
              label="Curso"
              value={draft.courseId ?? ''}
              onChange={(e) => setCourse(e.target.value)}
            >
              <option value="">Sem curso</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </PropSelect>
          ) : null}
          {extra.allDay ? (
            <div className="flex min-h-12 items-center border-t border-divider">
              <Switch
                label="Dia inteiro"
                checked={draft.allDay}
                onCheckedChange={(allDay) => choose({ allDay, span: 0 })}
              />
            </div>
          ) : null}
          {extra.notes ? (
            <Notes value={draft.notes} onChange={(notes) => change({ ...draft, notes })} />
          ) : null}
        </div>
      ) : null}

      {kind === 'saved' ? (
        <>
          {moreButton ? <div className="-my-2.5 -ml-2.5">{moreButton}</div> : null}
          <div className="-mb-1.5 flex items-center justify-between gap-3 border-t border-divider pt-1.5 text-[13px]">
            <SaveIndicator
              saving={save.saving}
              failed={save.lastFailed !== undefined}
              onRetry={() => save.lastFailed && update.mutate(save.lastFailed)}
            />
            <Erase onClick={erase} />
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit">{kind === 'new' ? 'Criar evento' : 'Salvar'}</Button>
          {moreButton}
          {kind === 'series' ? <Erase onClick={erase} className="ml-auto" /> : null}
        </div>
      )}
      {kind === 'new' && !more && timed ? fit?.(draft.day, minutesOf(draft.start)) : null}
    </form>
  )
}

const Problem = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="m-0 -mt-1.5 text-[13px] font-medium text-danger-fg">
    <span aria-hidden="true">! </span>
    {children}
  </p>
)

const Erase = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-1.5 text-[13.5px] font-medium text-danger-fg hover:bg-hover focus-visible:shadow-focus',
      className,
    )}
  >
    Excluir
  </button>
)

type TitleProps = {
  fresh: boolean
  focus: boolean
  value: string
  error?: string
  onChange: (title: string) => void
}

/** Num evento novo é um campo; depois vira o título do cartão, que também se escreve. */
function Title({ fresh, focus, value, error, onChange }: TitleProps) {
  const id = useId()
  const shared = {
    'aria-label': 'Nome do evento',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? id : undefined,
    value,
    maxLength: 300,
  }
  return (
    <>
      {fresh ? (
        <input
          {...shared}
          data-autofocus={focus ? '' : undefined}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="O que vai ser?"
          onChange={(e) => onChange(e.target.value)}
          className={cn(fieldClass, 'min-h-[50px] px-4 text-[16px]')}
        />
      ) : (
        <textarea
          {...shared}
          rows={1}
          onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            e.currentTarget.blur()
          }}
          className="-mx-1.5 field-sizing-content resize-none rounded-item border-0 bg-transparent px-1.5 py-1 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] text-fg-1 focus-visible:shadow-focus"
        />
      )}
      {error ? <Problem id={id}>{error}</Problem> : null}
    </>
  )
}

/** Dia ou hora, com o nome em cima, dentro do campo. */
export function When({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  return (
    <div className="flex min-h-[58px] min-w-0 flex-col justify-center rounded-card border border-line-field bg-field px-2.5 py-1.5 focus-within:shadow-focus">
      <label htmlFor={id} className="text-[12px] text-fg-3">
        {label}
      </label>
      <input
        id={id}
        className="min-h-[22px] w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-left text-[14.5px] text-fg-1 [color-scheme:dark] outline-none focus-visible:shadow-none max-md:text-[16px] [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-date-and-time-value]:text-left"
        {...props}
      />
    </div>
  )
}

function Notes({ value, onChange }: { value: string; onChange: (notes: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5 border-t border-divider pt-3">
      <label htmlFor={id} className="text-[14px] text-fg-3">
        Notas
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={20000}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldClass, 'min-h-20 py-2.5')}
      />
    </div>
  )
}
