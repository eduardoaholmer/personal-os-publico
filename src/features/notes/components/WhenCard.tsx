import { type RefObject, useMemo, useRef } from 'react'

import { useTaskMutations, useTasks, WhenMenu } from '@/features/tasks'

import { type Clock } from '../wall'

type Props = {
  taskId: string | null
  clock: Clock
  /** Sem isso, abre no meio: quem pediu foi o aviso, que já saiu da tela. */
  anchor?: RefObject<HTMLElement | null>
  onClose: () => void
}

/** O "Quando?" de Tarefas, para a tarefa que nasceu num item da nota. */
export function WhenCard({ taskId, clock, anchor, onClose }: Props) {
  const { data } = useTasks()
  const { reschedule } = useTaskMutations()
  const nowhere = useRef<HTMLElement | null>(null)
  const task = data?.find((t) => t.id === taskId) ?? null
  const open = useMemo(() => (data ?? []).filter((t) => !t.completed_at && !t.parent_id), [data])
  return (
    <WhenMenu
      task={task}
      anchor={anchor ?? nowhere}
      tasks={open}
      today={clock.today}
      timeZone={clock.timeZone}
      onChoose={(chosen, day) => reschedule([chosen], day, clock.timeZone)}
      onClose={onClose}
    />
  )
}
