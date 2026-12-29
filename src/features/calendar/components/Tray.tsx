import { useState } from 'react'

import { Pane, Skeleton } from '@/components/ui'
import { dueDay, type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'

import { paintOf, useBoard } from '../board'
import { Dot, Draggable } from './blocks'

const NOTHING = 'Nada esperando. Toda tarefa tem um dia.'

function useLate() {
  const { clock, timeZone } = useBoard()
  return (task: Task) => (dueDay(task, timeZone) ?? clock.today) < clock.today
}

/** "Para encaixar", presa embaixo da semana: arraste para um horário ou toque para ver onde cabe. */
export function Tray({ tasks, loading }: { tasks: Task[]; loading: boolean }) {
  const { paint, openTask } = useBoard()
  const isLate = useLate()
  return (
    <section
      aria-label="Para encaixar"
      data-grid-tray=""
      className="sticky bottom-0 z-9 flex items-center gap-4 border-t border-line-strong bg-agenda-tray pt-3 pr-[18px] pb-[13px] pl-[22px]"
    >
      <h2 className="m-0 shrink-0 font-display text-[15px] font-semibold">Para encaixar</h2>
      {tasks.length ? (
        <ul className="m-0 -my-[3px] no-scrollbar flex flex-1 list-none gap-2 overflow-x-auto mask-r-from-[calc(100%-40px)] p-[3px]">
          {tasks.map((task) => (
            <li key={task.id} className="shrink-0 last:pr-9">
              <Draggable
                as="span"
                dragId={`encaixar:${task.id}`}
                data={{ kind: 'task', task }}
                data-item={`task:${task.id}`}
                style={paintOf(paint(task.workspace_id))}
                className="block"
              >
                <button
                  type="button"
                  data-open=""
                  aria-haspopup="dialog"
                  onClick={() => openTask(task)}
                  className="flex min-h-11 max-w-[320px] cursor-[inherit] items-center gap-[9px] rounded-full border border-line bg-fill-strong px-[15px] text-[13.5px] font-medium text-fg-1 hover:bg-fill-active focus-visible:shadow-focus"
                >
                  <Dot />
                  <span className="truncate">{task.title}</span>
                  {isLate(task) ? (
                    <span className="shrink-0 text-[13px] font-semibold text-danger-soft">! Atrasada</span>
                  ) : null}
                </button>
              </Draggable>
            </li>
          ))}
        </ul>
      ) : (
        // Vazia ou carregando, tem a mesma altura: a grade não pula quando as tarefas chegam.
        <p className="m-0 flex min-h-11 items-center text-[13.5px] text-fg-2">
          {loading ? <Skeleton className="h-4 w-48" /> : NOTHING}
        </p>
      )}
    </section>
  )
}

/** Numa lista longa, o resto fica atrás de "Ver mais". */
const FIRST = 6

/** O mesmo no celular, em lista. */
export function TrayList({ tasks }: { tasks: Task[] }) {
  const { paint, openTask } = useBoard()
  const isLate = useLate()
  const [all, setAll] = useState(false)
  const shown = all ? tasks : tasks.slice(0, FIRST)
  return (
    <Pane aria-label="Para encaixar" className="gap-1.5!">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-display text-[17px] font-semibold">Para encaixar</h2>
        {tasks.length ? <span className="text-[13px] text-fg-3 tabular">{tasks.length}</span> : null}
      </div>
      {tasks.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {shown.map((task) => (
            <li
              key={task.id}
              data-item={`task:${task.id}`}
              className="border-t border-divider first:border-t-0"
              style={paintOf(paint(task.workspace_id))}
            >
              <button
                type="button"
                data-open=""
                aria-haspopup="dialog"
                onClick={() => openTask(task)}
                className="flex min-h-[54px] w-full cursor-pointer items-center gap-3 rounded-item border-0 bg-transparent p-0 py-2 text-left text-[14.5px] font-medium text-fg-1 focus-visible:shadow-focus"
              >
                <Dot />
                <span className="min-w-0 wrap-break-word">{task.title}</span>
                <span
                  className={cn(
                    'ml-auto shrink-0 text-[13px]',
                    isLate(task) ? 'font-semibold text-danger-soft' : 'text-link',
                  )}
                >
                  {isLate(task) ? '! Atrasada' : 'Encaixar'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[14px] text-fg-2">{NOTHING}</p>
      )}
      {!all && tasks.length > FIRST ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-11 cursor-pointer self-start rounded-item border-0 bg-transparent px-0 text-[14px] font-medium text-link focus-visible:shadow-focus"
        >
          Ver mais {tasks.length - FIRST}
        </button>
      ) : null}
    </Pane>
  )
}
