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
  IconCheck,
  IconClose,
  IconPlus,
  PropSelect,
  RoundCheck,
  SaveIndicator,
  Segmented,
  Steps,
} from '@/components/ui'
import {
  changeReminder,
  ReminderNotice,
  ReminderOptions,
  type ReminderPair,
  reminderValues,
} from '@/features/reminders'
import { cn } from '@/lib/cn'
import { daysBetween, localDateKey, localTime, shortDate, zonedToUtc } from '@/lib/dates'
import { describeRule, recurrencePresets } from '@/lib/recurrence'
import { useOnLeave } from '@/lib/useOnLeave'

import { type TaskPatch } from '../api'
import { CourseOptions, coursesFor, TaskDetailsExtras } from '../extras'
import { dueDay, isLate } from '../grouping'
import { useTaskMutations, useTaskSaveState } from '../hooks'
import {
  PRIORITY_LABELS,
  type ProjectOption,
  STATUS_LABELS,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../types'
import { quickDays } from '../weeks'

export type WorkspaceOption = { id: string; name: string; dotClass: string }

type Props = {
  task: Task
  subtasks: Task[]
  workspaces: WorkspaceOption[]
  /** Projetos ativos, para ligar a tarefa a um projeto e marco. */
  projects?: ProjectOption[]
  timeZone: string
  now: Date
  onClose: () => void
}

const focusField = 'outline-none focus:border-accent/60 focus:bg-accent/8 focus:ring-3 focus:ring-accent/22'
const notesField = `min-h-[92px] w-full resize-y rounded-card border border-line-field bg-field px-3.5 py-3 text-[15px] leading-relaxed text-fg-1 placeholder:text-fg-3 ${focusField}`

/** Um bloco do painel, com o título em cima. */
function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <div className="flex items-baseline gap-2">
        <h3 id={id} className="m-0 font-display text-[15px] font-semibold">
          {title}
        </h3>
        {note ? <span className="text-[13px] text-fg-3 tabular">{note}</span> : null}
      </div>
      {children}
    </section>
  )
}

/** Dia e hora, com o nome dentro do campo. */
function When({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  return (
    <div className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 rounded-card border border-line-field bg-field px-3.5 text-[13.5px] focus-within:shadow-focus">
      <label htmlFor={id} className="text-fg-3">
        {label}
      </label>
      <input
        id={id}
        className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[14px] text-fg-1 [color-scheme:dark] outline-none focus-visible:shadow-none"
        {...props}
      />
    </div>
  )
}

/** Painel de detalhes: quando, andamento, subtarefas, notas, propriedades e salvamento. */
export function TaskDetails({ task, subtasks, workspaces, projects = [], timeZone, now, onClose }: Props) {
  const { update, complete, reopen, create, remove } = useTaskMutations()
  const save = useTaskSaveState(task.id)
  const id = useId()
  const today = localDateKey(now, timeZone)
  const workspace = workspaces.find((w) => w.id === task.workspace_id)
  const done = Boolean(task.completed_at)
  const day = dueDay(task, timeZone)
  const late = isLate(task, now, timeZone)
  const currentProject = projects.find((p) => p.id === task.project_id)
  const reminders = {
    remind_before: task.remind_before ?? null,
    remind_before_2: task.remind_before_2 ?? null,
  }
  const renderExtras = useContext(TaskDetailsExtras)
  const courses = coursesFor(useContext(CourseOptions), task.course_id)

  function patch(changes: TaskPatch) {
    update.mutate({ id: task.id, patch: changes })
  }

  // Prazo: dia + hora opcional. Sem hora, guarda o dia às 00:00 UTC.
  function setDue(nextDay: string, time: string) {
    if (!nextDay) {
      patch({
        due_at: null,
        has_time: false,
        recurrence: null,
        ...(reminders.remind_before !== null ? { remind_before: null } : {}),
        ...(reminders.remind_before_2 !== null ? { remind_before_2: null } : {}),
      })
      return
    }
    patch(
      time
        ? { due_at: zonedToUtc(nextDay, time, timeZone).toISOString(), has_time: true }
        : { due_at: `${nextDay}T00:00:00.000Z`, has_time: false },
    )
  }

  // Só o que mudou vai para a fila: o outro lembrete pode ter mudado em outro aparelho.
  function setReminders(next: ReminderPair) {
    patch({
      ...(next.remind_before !== reminders.remind_before ? { remind_before: next.remind_before } : {}),
      ...(next.remind_before_2 !== reminders.remind_before_2
        ? { remind_before_2: next.remind_before_2 }
        : {}),
    })
  }

  const time = task.has_time && task.due_at ? localTime(new Date(task.due_at), timeZone) : ''
  const quick = quickDays(today).slice(0, 3)
  const doneSubs = subtasks.filter((s) => s.completed_at).length

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-2 pt-3 pr-3.5 pl-5 md:pl-[22px]">
        <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-fg-2">
          <span
            aria-hidden="true"
            className={cn('size-[7px] shrink-0 rounded-full', workspace?.dotClass ?? 'bg-fg-3')}
          />
          <span className="truncate">
            {[workspace?.name ?? 'Sem espaço', currentProject?.name].filter(Boolean).join(' · ')}
          </span>
        </span>
        <button
          type="button"
          aria-label="Fechar detalhes"
          onClick={onClose}
          className="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg-1 hover:bg-hover focus-visible:shadow-focus"
        >
          <IconClose size={16} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 pt-1 pb-5 md:px-[22px]">
        <div className="flex flex-col items-start gap-3.5">
          <TitleField key={task.id} task={task} onSave={(title) => patch({ title })} />
          {done ? (
            <Button variant="glass" onClick={() => reopen(task)}>
              ✓ Feita. Reabrir
            </Button>
          ) : (
            <Button onClick={() => complete(task, timeZone)}>
              <IconCheck size={16} />
              Concluir
            </Button>
          )}
        </div>

        <Block title="Quando">
          <div role="group" aria-label="Dia rápido" className="flex flex-wrap gap-2">
            {[...quick, { day: null, label: 'Sem data' }].map((option, i) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={day === option.day}
                onClick={() => day !== option.day && setDue(option.day ?? '', time)}
                className={cn(
                  'min-h-11 cursor-pointer rounded-full border px-[15px] text-[13.5px] font-medium focus-visible:shadow-focus',
                  day !== option.day
                    ? 'border-line bg-fill text-fg-2 hover:text-fg-1'
                    : i === 0
                      ? 'border-lume-line bg-lume-dim text-fg-1'
                      : 'border-line-strong bg-fill-active text-fg-1',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <When
              label="Dia"
              type="date"
              value={day ?? ''}
              onChange={(event) => setDue(event.target.value, time)}
            />
            {day ? (
              <When
                label="Hora"
                type="time"
                value={time}
                onChange={(event) => setDue(day, event.target.value)}
              />
            ) : null}
          </div>
          {late && day ? (
            <p className="m-0 text-[13.5px] font-semibold text-danger-soft">
              {day === today
                ? `! Passou das ${time}`
                : `! Venceu ${daysBetween(day, today) === 1 ? 'ontem' : `em ${shortDate(day, Number(today.slice(0, 4)))}`}`}
            </p>
          ) : null}
        </Block>

        <Block title={done ? 'Prioridade' : 'Andamento'}>
          {done ? null : (
            <Segmented
              aria-label="Andamento"
              className="flex! w-full *:min-h-11! *:flex-1 *:px-1.5!"
              value={task.status as TaskStatus}
              onChange={(status) => patch({ status })}
              options={(['todo', 'doing', 'review'] as const).map((status) => ({
                value: status as TaskStatus,
                label: STATUS_LABELS[status],
              }))}
            />
          )}
          <Segmented
            aria-label="Prioridade"
            className="flex! w-full *:min-h-11! *:flex-1 *:px-1.5!"
            value={task.priority as TaskPriority}
            onChange={(priority) => patch({ priority })}
            options={(['high', 'medium', 'low'] as const).map((priority) => ({
              value: priority as TaskPriority,
              label: PRIORITY_LABELS[priority],
            }))}
          />
        </Block>

        <Block title="Subtarefas" note={subtasks.length ? `${doneSubs} de ${subtasks.length}` : undefined}>
          {subtasks.length ? (
            <>
              <Steps size="sm" steps={subtasks.map((s) => ({ value: s.completed_at ? 1 : 0 }))} />
              <ul className="m-0 flex list-none flex-col p-0">
                {subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex min-h-[46px] items-center border-t border-divider first:border-t-0"
                  >
                    <RoundCheck
                      id={`${id}-sub-${sub.id}`}
                      checked={Boolean(sub.completed_at)}
                      onChange={(next) => (next ? complete(sub, timeZone, { silent: true }) : reopen(sub))}
                      className="-ml-[9px]"
                    />
                    <label
                      htmlFor={`${id}-sub-${sub.id}`}
                      className={cn(
                        'min-w-0 flex-1 cursor-pointer py-2.5 text-[14.5px] leading-snug break-words',
                        sub.completed_at ? 'text-fg-3 line-through' : 'text-fg-1',
                      )}
                    >
                      {sub.title}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <AddSubtask
            onAdd={(title) =>
              create.mutate({
                id: crypto.randomUUID(),
                workspace_id: task.workspace_id,
                parent_id: task.id,
                title,
                position: subtasks.length + 1,
              })
            }
          />
        </Block>

        <Block title="Notas">
          <NotesField key={task.id} task={task} onSave={(notes) => patch({ notes })} />
        </Block>

        <div className="flex flex-col">
          <PropSelect
            label="Espaço"
            value={task.workspace_id}
            onChange={(event) =>
              // A tarefa de projeto fica no espaço do projeto: trocar o espaço solta o projeto.
              patch(
                task.project_id
                  ? { workspace_id: event.target.value, project_id: null, milestone_id: null }
                  : { workspace_id: event.target.value },
              )
            }
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </PropSelect>
          {projects.length > 0 || task.project_id ? (
            <PropSelect
              label="Projeto"
              value={task.project_id ?? ''}
              onChange={(event) => {
                const project = projects.find((p) => p.id === event.target.value)
                patch(
                  project
                    ? { project_id: project.id, workspace_id: project.workspace_id, milestone_id: null }
                    : { project_id: null, milestone_id: null },
                )
              }}
            >
              <option value="">Sem projeto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </PropSelect>
          ) : null}
          {currentProject && currentProject.milestones.length > 0 ? (
            <PropSelect
              label="Marco"
              value={task.milestone_id ?? ''}
              onChange={(event) => patch({ milestone_id: event.target.value || null })}
            >
              <option value="">Sem marco</option>
              {currentProject.milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </PropSelect>
          ) : null}
          {courses.length > 0 ? (
            <PropSelect
              label="Curso"
              value={task.course_id ?? ''}
              onChange={(event) => patch({ course_id: event.target.value || null })}
            >
              <option value="">Sem curso</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </PropSelect>
          ) : null}
          {day ? (
            <>
              <PropSelect
                label="Repetição"
                value={task.recurrence ?? ''}
                onChange={(event) => patch({ recurrence: event.target.value || null })}
              >
                <option value="">Não se repete</option>
                {recurrencePresets(day).map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
                {task.recurrence && !recurrencePresets(day).some((p) => p.value === task.recurrence) ? (
                  <option value={task.recurrence}>{describeRule(task.recurrence)}</option>
                ) : null}
              </PropSelect>
              <PropSelect
                label="Lembrete"
                value={reminders.remind_before ?? ''}
                onChange={(event) => setReminders(changeReminder(reminders, 1, event.target.value))}
              >
                <ReminderOptions reminders={reminders} slot={1} timed={task.has_time} />
              </PropSelect>
              {reminders.remind_before !== null ? (
                <PropSelect
                  label="Segundo lembrete"
                  value={reminders.remind_before_2 ?? ''}
                  onChange={(event) => setReminders(changeReminder(reminders, 2, event.target.value))}
                >
                  <ReminderOptions reminders={reminders} slot={2} timed={task.has_time} />
                </PropSelect>
              ) : null}
              {task.due_at && reminders.remind_before !== null && !done ? (
                <ReminderNotice
                  when={task.has_time ? { at: task.due_at } : { day }}
                  before={reminderValues(reminders)}
                  timeZone={timeZone}
                  now={now}
                />
              ) : null}
            </>
          ) : (
            <p className="m-0 border-t border-divider pt-3 text-[13.5px] text-fg-3">
              Com um dia marcado, dá para repetir e ter lembrete.
            </p>
          )}
        </div>

        {renderExtras?.(task)}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 border-t border-divider px-5 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))] text-[13px] md:px-[22px]">
        <SaveIndicator
          saving={save.saving}
          failed={Boolean(save.lastFailed)}
          onRetry={() => save.lastFailed && update.mutate(save.lastFailed)}
        />
        <span className="text-fg-3">
          Criada em {shortDate(localDateKey(new Date(task.created_at), timeZone), Number(today.slice(0, 4)))}
        </span>
        <button
          type="button"
          className="-mr-2 ml-auto min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-2 text-[13px] font-medium text-danger-fg hover:bg-hover focus-visible:shadow-focus"
          onClick={() => {
            remove(task)
            onClose()
          }}
        >
          Excluir <span className="sr-only">tarefa</span>
        </button>
      </div>
    </div>
  )
}

function TitleField({ task, onSave }: { task: Task; onSave: (title: string) => void }) {
  const [value, setValue] = useState(task.title)
  const id = useId()

  function commit() {
    const title = value.trim()
    if (!title) {
      setValue(task.title)
      return
    }
    if (title !== task.title) onSave(title)
  }
  useOnLeave(commit)

  return (
    <div className="-mx-1.5 w-[calc(100%+12px)]">
      <label htmlFor={id} className="sr-only">
        Título
      </label>
      <textarea
        id={id}
        rows={1}
        value={value}
        maxLength={500}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        className="field-sizing-content w-full resize-none rounded-item border border-transparent bg-transparent px-1.5 py-1 font-display text-[23px] leading-[1.25] font-semibold tracking-[-0.025em] text-fg-1 outline-none hover:border-line focus:border-accent/60 focus:bg-accent/8"
      />
    </div>
  )
}

/** Notas com salvamento automático: 700 ms depois de parar de digitar, ou ao sair do campo. */
function NotesField({ task, onSave }: { task: Task; onSave: (notes: string) => void }) {
  const [value, setValue] = useState(task.notes)
  const saved = useRef(task.notes)
  const timer = useRef<number | undefined>(undefined)
  const id = useId()

  function flush(next: string) {
    window.clearTimeout(timer.current)
    if (next !== saved.current) {
      saved.current = next
      onSave(next)
    }
  }

  useOnLeave(() => flush(value))

  return (
    <>
      <label htmlFor={id} className="sr-only">
        Notas da tarefa
      </label>
      <textarea
        id={id}
        value={value}
        rows={4}
        maxLength={20000}
        placeholder="Contexto, links, próximos passos…"
        onChange={(event) => {
          const next = event.target.value
          setValue(next)
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => flush(next), 700)
        }}
        onBlur={() => flush(value)}
        className={notesField}
      />
    </>
  )
}

function AddSubtask({ onAdd }: { onAdd: (title: string) => void }) {
  const [title, setTitle] = useState('')
  const id = useId()
  function submit(event: FormEvent) {
    event.preventDefault()
    const value = title.trim()
    if (!value) return
    onAdd(value)
    setTitle('')
  }
  return (
    <form onSubmit={submit} className="flex gap-2.5">
      <label htmlFor={id} className="sr-only">
        Nova subtarefa
      </label>
      <input
        id={id}
        value={title}
        maxLength={500}
        autoComplete="off"
        placeholder="Adicionar subtarefa"
        onChange={(event) => setTitle(event.target.value)}
        className={`min-h-[46px] min-w-0 flex-1 rounded-full border border-line-field bg-field px-[18px] text-[14px] text-fg-1 placeholder:text-fg-3 ${focusField}`}
      />
      <Button type="submit" variant="icon" aria-label="Adicionar subtarefa">
        <IconPlus size={18} />
      </Button>
    </form>
  )
}
