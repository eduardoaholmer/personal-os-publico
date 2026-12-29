import { toast } from '@/components/ui'
import { type Task, useTaskMutations } from '@/features/tasks'

/** A ligação entre um PR e uma tarefa do projeto. Fica na tarefa, e um PR tem uma só. */
export function usePullTasks(tasks: Task[], timeZone: string) {
  const { update, complete } = useTaskMutations()

  function link(number: number, taskId: string | null) {
    for (const task of tasks)
      if (task.pull_number === number && task.id !== taskId)
        update.mutate({ id: task.id, patch: { pull_number: null, pull_answered: false } })
    if (taskId) update.mutate({ id: taskId, patch: { pull_number: number, pull_answered: false } })
  }

  const finish = (task: Task) => complete(task, timeZone, { message: `Concluída: ${task.title}` })

  /** Ainda falta algo: o app não pergunta de novo por este PR. */
  function notYet({ id }: Task) {
    update.mutate({ id, patch: { pull_answered: true } })
    toast({
      message: 'A tarefa continua aberta',
      action: { label: 'Desfazer', onClick: () => update.mutate({ id, patch: { pull_answered: false } }) },
    })
  }

  return { link, finish, notYet }
}
