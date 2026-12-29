import { useState } from 'react'

import { Button, IconCheck, IconProjects, IconRestore } from '@/components/ui'
import { cn } from '@/lib/cn'
import { dayAndMonth } from '@/lib/dates'

import { endsText, SOON } from '../describe'
import { type Spaces } from '../spaces'
import { type TrashItem } from '../types'

const upper = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** "Tarefa ▪ Pessoal". */
export function ScrapKind({ item, spaces }: { item: TrashItem; spaces: Spaces }) {
  const space = item.row.workspace_id ? spaces.get(item.row.workspace_id) : undefined
  return (
    <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-fg-2">
      <item.Icon size={16} className="shrink-0 text-fg-3" />
      {item.type}
      {space ? (
        <>
          <span aria-hidden="true" className={cn('ml-1 size-2 shrink-0 rounded-[3px]', space.dot)} />
          <span className="truncate">{space.name}</span>
        </>
      ) : null}
    </span>
  )
}

/** A folha do item aberto: o que é, o que volta com ele, quando some e os dois caminhos. */
export function Scrap({
  item,
  year,
  onRestore,
  onDrop,
}: {
  item: TrashItem
  /** O ano de hoje: a data só mostra o ano quando é outro. */
  year: number
  onRestore: () => void
  onDrop: () => void
}) {
  const [sure, setSure] = useState(false)
  const soon = item.left <= SOON
  return (
    <>
      {item.snippet ? (
        <p className="m-0 line-clamp-4 text-[14px] leading-normal break-words whitespace-pre-line text-fg-2">
          {item.snippet}
        </p>
      ) : null}
      {item.returns.length ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13.5px]">
          {item.returns.map((said, i) => {
            const Icon = i === 0 && said.startsWith('Volta para') ? IconProjects : IconRestore
            return (
              <li key={said} className="flex items-start gap-2">
                <Icon size={16} className="mt-0.5 shrink-0 text-link" />
                {said}
              </li>
            )
          })}
        </ul>
      ) : null}
      <p className="m-0 text-[13px] text-fg-3">
        {item.gone} em {dayAndMonth(item.deletedOn, year)}.{' '}
        <span className={cn(soon && 'font-semibold text-danger-soft')}>
          {soon ? '! ' : ''}
          {upper(endsText(item.left))}
        </span>
      </p>
      {sure && item.stays ? (
        <p className="m-0 flex items-start gap-2 text-[13px] text-fg-2">
          <IconCheck size={15} className="mt-0.5 shrink-0 text-success" />
          {item.stays}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        <Button data-autofocus="" onClick={onRestore}>
          <IconRestore size={16} />
          Restaurar
        </Button>
        <button
          type="button"
          onClick={() => (sure ? onDrop() : setSure(true))}
          onBlur={() => setSure(false)}
          className={cn(
            'min-h-[46px] cursor-pointer rounded-full border-0 bg-transparent px-2.5 text-[14px] font-medium text-danger-soft hover:bg-hover focus-visible:shadow-focus',
            sure && 'bg-danger/14! inset-ring inset-ring-danger/50',
          )}
        >
          {sure ? 'Não tem volta. Excluir?' : 'Excluir de vez'}
        </button>
        <span role="status" className="sr-only">
          {sure ? 'Não tem volta. Toque de novo para excluir.' : ''}
        </span>
      </div>
    </>
  )
}
