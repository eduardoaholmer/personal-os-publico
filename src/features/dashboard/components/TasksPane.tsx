import { type FormEvent, useId, useState } from 'react'
import { Link } from 'react-router'

import { Button, fieldClass, IconPlus, RoundCheck } from '@/components/ui'
import { useCaptureTask } from '@/features/capture'
import { type Task, useTaskMutations } from '@/features/tasks'
import { cn } from '@/lib/cn'

import { count, paceText, taskTag } from '../labels'
import { compareFocus, type DashboardData } from '../useDashboardData'
import { Block, BlockError, Dot, RowsSkeleton } from './parts'

type Tab = 'hoje' | 'atrasadas' | 'andamento' | 'todas'
const TABS: Array<[Tab, string]> = [
  ['hoje', 'Hoje'],
  ['atrasadas', 'Atrasadas'],
  ['andamento', 'Em andamento'],
  ['todas', 'Todas'],
]
const OPEN_SHOWN = 6
const DONE_SHOWN = 3

/**
 * As tarefas do dia, com as feitas no fim da lista, e o ritmo da semana. No primeiro dia (`first`) o
 * campo de escrever já está no topo da página.
 */
export function TasksPane({ data, first }: { data: DashboardData; first: boolean }) {
  const [tab, setTab] = useState<Tab>('hoje')
  const { today, timeZone, open, overdue, focus, doneToday, doneWeek, doneLastWeek, doneByDay } = data
  const query = data.queries.tasks

  const sorted = (list: Task[]) => [...list].sort(compareFocus(today, timeZone))
  const lists: Record<Tab, Task[]> = {
    hoje: focus,
    atrasadas: sorted(overdue),
    andamento: sorted(open.filter((t) => t.status === 'doing' || t.status === 'review')),
    todas: sorted(open),
  }
  const items = lists[tab]
  const done = tab === 'hoje' ? doneToday.slice(0, DONE_SHOWN) : []
  const more = items.length - OPEN_SHOWN
  const started = open.length + doneWeek > 0

  return (
    <Block title="Tarefas" link={{ to: '/tarefas', label: 'Ver todas' }}>
      <div
        role="tablist"
        aria-label="Filtro de tarefas"
        className="-mx-1.5 no-scrollbar flex gap-1 overflow-x-auto"
      >
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border-0 px-3.5 text-[13.5px] font-medium focus-visible:shadow-focus',
              tab === id ? 'bg-fill-active text-fg-1' : 'bg-transparent text-fg-2 hover:text-fg-1',
            )}
          >
            {label}
            {query.data ? (
              <span
                className={cn(
                  'text-[12.5px] tabular',
                  id === 'atrasadas' && overdue.length ? 'font-semibold text-danger-soft' : 'text-fg-3',
                )}
              >
                {lists[id].length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={TABS.find(([id]) => id === tab)?.[1]} className="flex flex-1 flex-col">
        {query.isPending ? (
          <RowsSkeleton label="Carregando tarefas" rows={4} />
        ) : query.isError && !query.data ? (
          <BlockError what="as tarefas" onRetry={() => void query.refetch()} />
        ) : items.length + done.length === 0 ? (
          <Nothing tab={tab} open={open.length} started={started} onAll={() => setTab('todas')} />
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {[...items.slice(0, OPEN_SHOWN), ...done].map((task) => (
              <TaskLine key={task.id} task={task} data={data} />
            ))}
          </ul>
        )}
        {more > 0 ? (
          <Link
            to="/tarefas"
            className="inline-flex min-h-11 items-center self-start rounded-item text-[13.5px] font-medium text-link no-underline hover:underline focus-visible:shadow-focus"
          >
            Mais {more} em Tarefas
          </Link>
        ) : null}
      </div>

      {first ? null : <AddTask today={today} />}

      {doneWeek + doneLastWeek > 0 ? (
        <div className="flex items-center justify-between gap-3 border-t border-divider pt-3.5 text-[13px] text-fg-2">
          <p className="m-0">
            <strong className="font-semibold text-fg-1">{count(doneWeek, 'feita', 'feitas')}</strong> em 7
            dias
            <span className="block text-fg-3">{paceText(doneWeek, doneLastWeek)}</span>
          </p>
          <Bars values={doneByDay} />
        </div>
      ) : null}
    </Block>
  )
}

/** Uma tarefa: a bolinha conclui, o resto abre os detalhes. */
function TaskLine({ task, data }: { task: Task; data: DashboardData }) {
  const { complete, reopen } = useTaskMutations()
  const { now, today, timeZone } = data
  const done = Boolean(task.completed_at)
  const tag = taskTag(task, { now, today, timeZone })
  const ws = data.wsById.get(task.workspace_id)
  const subtasks = data.subtasksOf(task.id)
  const about = [
    ws?.name,
    data.projectNames.get(task.project_id ?? ''),
    subtasks.total ? `${subtasks.done} de ${subtasks.total} subtarefas` : null,
  ].filter(Boolean)
  return (
    <li className="flex items-center gap-0.5 border-t border-divider first:border-t-0">
      <RoundCheck
        checked={done}
        label={`${done ? 'Reabrir' : 'Concluir'}: ${task.title}`}
        progress={subtasks.total ? subtasks.done / subtasks.total : 0}
        onChange={(next) => (next ? complete(task, timeZone) : reopen(task))}
        className="-ml-2.5"
      />
      <Link
        to={`/tarefas?tarefa=${task.id}`}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-item py-2 text-fg-1 no-underline hover:bg-hover focus-visible:shadow-focus"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              'line-clamp-2 text-[14.5px] leading-snug font-medium break-words',
              done && 'text-fg-3 line-through',
            )}
          >
            {task.title}
          </span>
          <span className="flex min-w-0 items-center gap-[7px] text-[13px] text-fg-3">
            <Dot className={ws?.dotClass} />
            <span className="truncate">{about.join(' · ')}</span>
          </span>
        </span>
        <span
          className={cn(
            'shrink-0 text-[13px] whitespace-nowrap tabular',
            tag.tone === 'late'
              ? 'font-semibold text-danger-soft'
              : tag.tone === 'strong'
                ? 'text-fg-1'
                : 'text-fg-2',
          )}
        >
          {tag.text}
        </span>
      </Link>
    </li>
  )
}

const EMPTY: Record<Tab, string> = {
  hoje: 'Nada com prazo para hoje.',
  atrasadas: 'Nada atrasado.',
  andamento: 'Nenhuma tarefa em andamento.',
  todas: 'Nenhuma tarefa aberta.',
}

function Nothing({
  tab,
  open,
  started,
  onAll,
}: {
  tab: Tab
  open: number
  started: boolean
  onAll: () => void
}) {
  return (
    <div className="m-auto flex max-w-[34ch] flex-col items-center gap-1 px-2 py-5 text-center text-[14.5px] text-fg-2">
      <p className="m-0 font-display text-widget text-fg-1">
        {started ? EMPTY[tab] : 'Nenhuma tarefa ainda'}
      </p>
      {started ? null : <p className="m-0">As que você guardar aparecem aqui, as de hoje primeiro.</p>}
      {tab === 'hoje' && open ? (
        <Button variant="text" size="sm" onClick={onAll}>
          {open === 1 ? 'Ver a que está aberta' : `Ver as ${open} abertas`}
        </Button>
      ) : null}
    </div>
  )
}

/** O campo de uma linha. Sem data no texto, a tarefa é para hoje. */
function AddTask({ today }: { today: string }) {
  const id = useId()
  const capture = useCaptureTask()
  const [text, setText] = useState('')
  function add(event: FormEvent) {
    event.preventDefault()
    if (capture.save(capture.parse(text), today)) setText('')
  }
  return (
    <form onSubmit={add} className="flex gap-2.5">
      <label htmlFor={id} className="sr-only">
        Adicionar tarefa para hoje
      </label>
      <input
        id={id}
        value={text}
        maxLength={500}
        autoComplete="off"
        placeholder="Adicionar tarefa para hoje"
        onChange={(event) => setText(event.target.value)}
        className={cn(fieldClass, 'rounded-full px-[18px]')}
      />
      <Button variant="icon" type="submit" aria-label="Adicionar">
        <IconPlus size={18} />
      </Button>
    </form>
  )
}

/** Feitas por dia; a barra de hoje é a amarela. */
function Bars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  return (
    <span
      role="img"
      aria-label={`Feitas por dia, até hoje: ${values.join(', ')}`}
      className="flex h-[26px] shrink-0 items-end gap-1"
    >
      {values.map((value, i) => (
        <span
          key={i}
          className={cn('w-[9px] rounded-[3px]', i === values.length - 1 ? 'bg-lume' : 'bg-tick-busy')}
          style={{ height: `max(3px, ${(value / max) * 100}%)` }}
        />
      ))}
    </span>
  )
}
