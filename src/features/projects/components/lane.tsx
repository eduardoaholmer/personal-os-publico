import { type FormEvent, useId, useState } from 'react'

import { fieldClass } from '@/components/ui'
import { cn } from '@/lib/cn'

import { overLimit } from '../columns'

/** Ao lado do nome da coluna: quantas tem ou, com limite, "2 de 3". */
export function LaneCount({ count, limit }: { count: number; limit: number | null }) {
  const over = overLimit(limit, count)
  return (
    <span
      className={cn(
        'font-sans text-[13px] tracking-normal tabular',
        over ? 'font-semibold text-danger-soft' : 'font-medium text-fg-3',
      )}
    >
      {over ? '! ' : ''}
      {limit ? `${count} de ${limit}` : count || ''}
      {over ? <span className="sr-only"> (acima do limite)</span> : null}
    </span>
  )
}

/** O espaço que ainda há em "Em andamento". */
export const Room = ({ text }: { text: string }) => (
  <li className="grid min-h-[62px] place-items-center rounded-widget border-[1.5px] border-dashed border-ticket-big-line text-[13.5px] text-fg-2">
    {text}
  </li>
)

export const OverLimit = ({ limit }: { limit: number }) => (
  <p className="m-0 rounded-control bg-warning/10 px-3.5 py-2.5 text-[13px] leading-[1.45] font-medium text-warning-fg">
    ! Passou do limite de {limit}. Termine uma antes de começar outra.
  </p>
)

/** Escrever e apertar Enter. O foco fica, para escrever a seguinte. */
export function AddTicket({
  target,
  onAdd,
}: {
  target: { id: string; name: string } | null
  onAdd: (title: string, milestoneId: string | null) => void
}) {
  const [title, setTitle] = useState('')
  const id = useId()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    onAdd(title.trim(), target?.id ?? null)
    setTitle('')
  }
  return (
    <form onSubmit={submit}>
      <label htmlFor={id} className="sr-only">
        Nova tarefa{target ? ` em ${target.name}` : ''}
      </label>
      <input
        id={id}
        data-new-task=""
        value={title}
        maxLength={500}
        autoComplete="off"
        enterKeyHint="done"
        placeholder="Nova tarefa"
        onChange={(event) => setTitle(event.target.value)}
        className={cn(fieldClass, 'min-h-11!')}
      />
    </form>
  )
}
