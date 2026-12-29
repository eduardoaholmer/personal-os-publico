import { RoundCheck } from '@/components/ui'
import { type Task } from '@/features/tasks'

import { type Clock, type ProjectView } from '../overview'
import { dueWords } from '../words'
import { DueText } from './parts'

type Props = {
  view: ProjectView
  clock: Clock
  onOpen: (task: Task) => void
  onDone: (task: Task) => void
}

const STAGE: Record<string, string> = { doing: 'Em andamento', review: 'Em revisão' }

/** A próxima tarefa do projeto, para concluir ou abrir sem sair da lista. */
export function NextTask({ view, clock, onOpen, onDone }: Props) {
  const task = view.nextTask
  if (!task)
    return (
      <p className="m-0 flex min-h-11 items-center text-[13px] text-fg-3">
        {view.tasks.length ? 'Tudo feito.' : 'Sem tarefas ainda.'}
      </p>
    )
  const due = dueWords(task, clock)
  // Atrasada há dias: o atraso é a notícia, e o resto não cabe.
  const stage = due?.text.startsWith('! Atrasada') ? undefined : STAGE[task.status]
  return (
    <div className="-ml-2.5 flex min-w-0 items-center">
      <RoundCheck checked={false} onChange={() => onDone(task)} label={`Concluir: ${task.title}`} />
      <button
        type="button"
        data-open={task.id}
        onClick={() => onOpen(task)}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center rounded-item border-0 bg-transparent p-0 text-left text-[14px] leading-[1.35] font-medium text-fg-1 focus-visible:shadow-focus"
      >
        <span className="line-clamp-2 wrap-anywhere">{task.title}</span>{' '}
        <span className="max-w-full truncate text-[12.5px] font-normal text-fg-3">
          {stage}
          {stage && due ? ' · ' : null}
          {due ? <DueText due={due} /> : stage ? null : 'Sem data'}
        </span>
      </button>
    </div>
  )
}
