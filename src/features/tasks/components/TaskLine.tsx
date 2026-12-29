import { type PointerEvent, type ReactNode, useContext } from 'react'

import { IconCalendar, RoundCheck } from '@/components/ui'
import { cn } from '@/lib/cn'
import { localTime } from '@/lib/dates'
import { describeRule } from '@/lib/recurrence'

import { CourseOptions } from '../extras'
import { dueLabel, isLate, type TaskGroup } from '../grouping'
import { PRIORITY_LABELS, STATUS_LABELS, type Task, type TaskPriority, type TaskStatus } from '../types'
import { waitingText } from '../weeks'
import { type WorkspaceOption } from './TaskDetails'

/** O que toda linha da tela precisa saber. */
export type LineContext = {
  workspaces: Map<string, WorkspaceOption>
  projectNames: Map<string, string>
  subtasks: Map<string, Task[]>
  selectedId: string | null
  now: Date
  today: string
  timeZone: string
  onOpen: (task: Task) => void
  onToggle: (task: Task, done: boolean) => void
  onWhen: (task: Task, button: HTMLElement) => void
  onGrab: (event: PointerEvent<HTMLElement>, task: Task) => void
}

/** Uma tarefa: a bolinha conclui, o meio abre os detalhes e a data muda o dia. */
export function TaskLine({ task, kind, line }: { task: Task; kind: TaskGroup['kind']; line: LineContext }) {
  const { today, timeZone } = line
  const done = Boolean(task.completed_at)
  const selected = task.id === line.selectedId
  const priority = task.priority as TaskPriority
  const workspace = line.workspaces.get(task.workspace_id)
  const course = useContext(CourseOptions).find((c) => c.id === task.course_id)
  const parts = line.subtasks.get(task.id) ?? []
  const partsDone = parts.filter((s) => s.completed_at).length
  const moving = task.status === 'doing' || task.status === 'review'

  const about: ReactNode[] = [
    <>
      <span
        aria-hidden="true"
        className={cn('mr-[7px] inline-block size-[7px] rounded-full align-[.1em]', workspace?.dotClass)}
      />
      {line.projectNames.get(task.project_id ?? '') ?? course?.name ?? workspace?.name}
    </>,
    moving && STATUS_LABELS[task.status as TaskStatus],
    parts.length > 0 && (
      <>
        {partsDone} de {parts.length}
        <span className="max-md:sr-only"> subtarefas</span>
      </>
    ),
    task.recurrence && describeRule(task.recurrence).toLocaleLowerCase('pt-BR'),
    kind === 'none' && !done && priority !== 'medium' && PRIORITY_LABELS[priority],
    kind === 'none' && !done && waitingText(task, today, timeZone),
  ].filter(Boolean)

  return (
    <li
      data-task={task.id}
      onPointerDown={done ? undefined : (event) => line.onGrab(event, task)}
      className="group/line relative touch-pan-y border-t border-divider first:border-t-0 data-swipe:overflow-clip"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 inset-y-px flex items-center justify-between rounded-control px-[18px] text-[13.5px] font-semibold opacity-0 group-data-swipe/line:opacity-100 group-data-[swipe=left]/line:bg-planned-dim group-data-[swipe=left]/line:text-violet-soft group-data-[swipe=right]/line:bg-accent/24 group-data-[swipe=right]/line:text-blue-soft"
      >
        <span className="group-data-[swipe=left]/line:invisible">✓ Concluir</span>
        <span className="group-data-[swipe=right]/line:invisible">Quando?</span>
      </span>
      <div
        data-row
        className={cn(
          'relative flex min-h-[60px] items-center rounded-control group-data-swipe/line:bg-pin md:min-h-[58px] md:gap-1',
          selected ? 'bg-accent/14 inset-ring inset-ring-accent/42' : 'hover:bg-hover',
          !done && 'lg:pointer-fine:cursor-grab',
        )}
      >
        <RoundCheck
          checked={done}
          label={`${done ? 'Reabrir' : 'Concluir'}: ${task.title}`}
          progress={parts.length ? partsDone / parts.length : 0}
          onChange={(next) => line.onToggle(task, next)}
        />
        <button
          type="button"
          data-open={task.id}
          aria-expanded={selected}
          onClick={() => line.onOpen(task)}
          className="flex min-h-[58px] min-w-0 flex-1 cursor-[inherit] flex-col justify-center gap-px rounded-item border-0 bg-transparent px-0 py-2 text-left leading-snug text-fg-1 select-none focus-visible:shadow-focus"
        >
          <span
            className={cn(
              'max-w-full text-[14.5px] font-medium break-words',
              done && 'text-fg-3 line-through',
            )}
          >
            {task.title}
          </span>{' '}
          {/* O ponto vem antes de cada parte e o recorte esconde o do começo da linha, também quando quebra. */}
          <span className="-ml-[15px] flex max-w-full flex-wrap text-[13px] text-fg-3 [clip-path:inset(0_0_0_15px)]">
            {about.map((part, i) => (
              <span
                key={i}
                className="max-w-full truncate before:inline-block before:w-[15px] before:text-center before:content-['·']"
              >
                {part}{' '}
              </span>
            ))}
          </span>
        </button>
        {done ? (
          <span className="px-3.5 text-[13px] whitespace-nowrap text-fg-3">✓ Feita</span>
        ) : (
          <>
            {kind !== 'none' && priority !== 'medium' ? (
              <span
                className={cn(
                  'px-0.5 text-[13px] font-medium whitespace-nowrap md:px-1.5',
                  priority === 'high' ? 'text-fg-1' : 'text-fg-3',
                )}
              >
                {priority === 'high' ? '↑' : '↓'}
                <span className="max-md:sr-only"> {priority === 'high' ? 'Alta' : 'Baixa'}</span>
              </span>
            ) : null}
            <WhenButton task={task} kind={kind} line={line} />
          </>
        )}
      </div>
    </li>
  )
}

/** A data da tarefa, que também muda o dia. Dentro do grupo de um dia, só a hora. */
function WhenButton({ task, kind, line }: { task: Task; kind: TaskGroup['kind']; line: LineContext }) {
  const { now, today, timeZone } = line
  const late = isLate(task, now, timeZone)
  const label = dueLabel(task, today, timeZone)
  const inDay = kind === 'today' || kind === 'day'
  const time = task.has_time && task.due_at ? localTime(new Date(task.due_at), timeZone) : null
  const text = kind === 'none' ? 'Quando?' : inDay ? time : label
  const shown = late && text ? `! ${text}` : text
  return (
    <button
      type="button"
      data-when={task.id}
      aria-haspopup="dialog"
      aria-label={
        kind === 'none' ? `Quando? ${task.title}` : `Quando: ${task.title}, ${late ? '! ' : ''}${label}`
      }
      title="Mudar o dia"
      onClick={(event) => line.onWhen(task, event.currentTarget)}
      className={cn(
        'grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent px-2.5 text-[13px] whitespace-nowrap tabular hover:bg-fill-active hover:text-fg-1 focus-visible:shadow-focus',
        kind === 'none' ? 'md:px-2' : 'md:px-3',
        late ? 'font-semibold text-danger-soft' : 'text-fg-2',
      )}
    >
      {shown ?? <IconCalendar size={18} className="text-fg-3" />}
    </button>
  )
}
