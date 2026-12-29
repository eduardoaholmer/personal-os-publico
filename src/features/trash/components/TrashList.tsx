import { useState } from 'react'

import { Button, IconRestore, Pane, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { SOON } from '../describe'
import { type Spaces } from '../spaces'
import { type TrashItem } from '../types'

/** Quantos aparecem por grupo antes de "Mostrar todos". */
const SHOWN = 40

/** Tudo em ordem de prazo: o que some nesta semana primeiro. */
export function TrashList({
  items,
  spaces,
  onOpen,
  onRestore,
}: {
  items: TrashItem[]
  spaces: Spaces
  onOpen: (key: string, from: HTMLElement) => void
  onRestore: (item: TrashItem) => void
}) {
  const soon = items.filter((item) => item.left <= SOON)
  // Do que acabou de cair para trás: é o que mais se procura.
  const later = items.filter((item) => item.left > SOON).reverse()
  const group = (title: string, list: TrashItem[]) =>
    list.length ? (
      <Group title={title} items={list} spaces={spaces} onOpen={onOpen} onRestore={onRestore} />
    ) : null
  return (
    <Pane aria-label="Itens na lixeira" className="gap-5! pb-3!">
      {group(soon.length === 1 ? 'Some nesta semana' : 'Somem nesta semana', soon)}
      {group(soon.length ? 'Com mais tempo' : 'Na lixeira', later)}
    </Pane>
  )
}

function Group({
  title,
  items,
  spaces,
  onOpen,
  onRestore,
}: { title: string; items: TrashItem[] } & Omit<Parameters<typeof TrashList>[0], 'items'>) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, SHOWN)
  return (
    <div className="flex flex-col gap-2">
      <h2 className="m-0 font-display text-widget">
        {title} <span className="font-medium text-fg-3 tabular">{items.length}</span>
      </h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-8 p-0 min-[73.75rem]:grid-cols-2">
        {shown.map((item) => (
          <Line key={item.key} item={item} spaces={spaces} onOpen={onOpen} onRestore={onRestore} />
        ))}
      </ul>
      {items.length > shown.length ? (
        <button type="button" onClick={() => setAll(true)} className={cn(quietButton, 'self-start')}>
          Mostrar todos os {items.length}
        </button>
      ) : null}
    </div>
  )
}

function Line({
  item,
  spaces,
  onOpen,
  onRestore,
}: { item: TrashItem } & Omit<Parameters<typeof TrashList>[0], 'items'>) {
  const { row, title, type, left, Icon } = item
  const from = row.extra.project || (row.workspace_id && spaces.get(row.workspace_id)?.name)
  const soon = left <= SOON
  const when = left === 0 ? 'hoje' : left === 1 ? 'amanhã' : `${left} dias`
  return (
    <li className="flex min-h-[62px] items-center gap-3 border-t border-line">
      <button
        type="button"
        data-line={item.key}
        onClick={(event) => onOpen(item.key, event.currentTarget)}
        className="-mx-1.5 flex min-h-[52px] min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-item border-0 bg-transparent px-1.5 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-item bg-fill-strong text-fg-2">
          <Icon size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14.5px] font-medium">{title}</span>
          <span className="truncate text-[12.5px] text-fg-3">{[type, from].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <span
        className={cn(
          'shrink-0 text-[12.5px] whitespace-nowrap tabular',
          soon ? 'font-semibold text-danger-soft' : 'text-fg-3',
        )}
      >
        <span className="sr-only">Some {left > 1 ? 'em ' : ''}</span>
        {soon ? '! ' : ''}
        {when}
      </span>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Restaurar ${title}`}
        onClick={() => onRestore(item)}
        className="max-md:size-11 max-md:p-0"
      >
        <IconRestore size={17} className="md:hidden" />
        <span className="max-md:hidden">Restaurar</span>
      </Button>
    </li>
  )
}
