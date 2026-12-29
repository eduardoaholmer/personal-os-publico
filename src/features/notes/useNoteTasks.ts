import { useQueryClient } from '@tanstack/react-query'

import { toast } from '@/components/ui'
import { type Task, useTaskMutations } from '@/features/tasks'
import { localTime } from '@/lib/dates'

import { notesKey } from './api'
import { readItem } from './as-task'
import { linkItem, unlinkTask } from './blocks'
import { useNoteMutations } from './hooks'
import { type Note } from './types'
import { type Clock, dayText, type Item } from './wall'

/** Quem está com a nota aberta tira o link pelo editor, para o cursor e o "desfazer" dele continuarem. */
const editors = new Map<string, (taskIds: string[]) => void>()
export function holdEditor(noteId: string, unlink: (taskIds: string[]) => void) {
  editors.set(noteId, unlink)
  return () => {
    if (editors.get(noteId) === unlink) editors.delete(noteId)
  }
}

type TurnOptions = {
  note: Pick<Note, 'id' | 'workspace_id'>
  texts: string[]
  /** Põe os links no texto, na mesma ordem dos itens. */
  write: (taskIds: string[], titles: string[]) => void
  /** Sem data, o aviso oferece escolher uma. */
  onWhen: (taskId: string) => void
}

/** Itens da nota que viram tarefa, e a marca que vale nos dois lados. */
export function useNoteTasks(clock: Clock) {
  const queryClient = useQueryClient()
  const tasks = useTaskMutations()
  const { update } = useNoteMutations()

  function undo(noteId: string, taskIds: string[]) {
    const deleted_at = new Date().toISOString()
    for (const id of taskIds) tasks.update.mutate({ id, patch: { deleted_at } })
    const unlink = editors.get(noteId)
    if (unlink) return unlink(taskIds)
    const note = queryClient.getQueryData<Note[]>(notesKey)?.find((n) => n.id === noteId)
    if (note) update.mutate({ id: noteId, patch: { content: taskIds.reduce(unlinkTask, note.content) } })
  }

  /** Cria a tarefa de cada item, com a data que estava escrita nele. */
  function turn({ note, texts, write, onWhen }: TurnOptions) {
    const made = texts.map((text) => {
      const { day, ...task } = readItem(text, clock)
      return { day, task: { id: crypto.randomUUID(), ...task } }
    })
    const [first] = made
    if (!first) return
    made.forEach(({ task }, i) =>
      tasks.create.mutate({ ...task, workspace_id: note.workspace_id, position: Date.now() + i }),
    )
    const ids = made.map(({ task }) => task.id)
    write(
      ids,
      made.map(({ task }) => task.title),
    )
    const time =
      first.task.has_time && first.task.due_at
        ? ` ${localTime(new Date(first.task.due_at), clock.timeZone)}`
        : ''
    const undoAction = { label: 'Desfazer', onClick: () => undo(note.id, ids) }
    if (made.length > 1) toast({ message: `${made.length} tarefas criadas.`, action: undoAction })
    else if (first.day)
      toast({ message: `Virou tarefa para ${dayText(first.day, clock.today)}${time}.`, action: undoAction })
    else
      toast({
        message: 'Virou tarefa, sem data.',
        actions: [{ label: 'Quando?', onClick: () => onWhen(first.task.id) }, undoAction],
      })
  }

  /** O mesmo, no mural: com a nota fechada, quem muda é o texto dela. */
  const turnClosed = (note: Note, items: Item[], onWhen: TurnOptions['onWhen']) =>
    turn({
      note,
      texts: items.map((item) => item.text),
      onWhen,
      write: (ids) => {
        const content = items.reduce((text, item, i) => {
          // O item apontava para uma tarefa que não existe mais.
          const free = item.taskId ? unlinkTask(text, item.taskId) : text
          return linkItem(free, item.line, ids[i] ?? '')
        }, note.content)
        update.mutate({ id: note.id, patch: { content } })
      },
    })

  /** Marcar o item conclui a tarefa, em todas as telas. */
  function toggle(task: Task) {
    if (!task.completed_at)
      return tasks.complete(task, clock.timeZone, { message: 'Tarefa concluída, aqui e em Tarefas.' })
    tasks.reopen(task)
    toast({ message: 'Tarefa reaberta.' })
  }

  return { turn, turnClosed, toggle }
}
