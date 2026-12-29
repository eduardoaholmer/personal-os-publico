import { type CSSProperties, useState } from 'react'

import { IconPencil, IconPlus, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type LibraryOverview } from '../hooks'
import { monogram } from '../links'

const key =
  'flex h-[50px] cursor-pointer items-center gap-2.5 border-0 pr-4 pb-1 pl-2 text-[14px] font-medium whitespace-nowrap no-underline wide-key hover:translate-y-px focus-visible:shadow-focus active:wide-key-down'

/** Os sites de todo dia, numa fileira de teclas: um toque abre; em "Editar", o toque muda a tecla. */
export function Shortcuts({
  overview,
  onNew,
  onEdit,
}: {
  overview: LibraryOverview
  onNew: () => void
  onEdit: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const { shortcuts, spaces } = overview
  const some = shortcuts.length > 0
  return (
    <nav aria-label="Atalhos" className="-mx-4 md:mx-0">
      <ul className="relative m-0 no-scrollbar flex list-none gap-2.5 overflow-x-auto px-4 pt-1 pb-3 md:flex-wrap md:overflow-visible md:px-0">
        {shortcuts.map((link) => {
          const body = (
            <>
              <span
                aria-hidden="true"
                style={{ '--c': spaces.get(link.workspace_id)?.css } as CSSProperties}
                className="grid h-8 w-[34px] shrink-0 place-items-center rounded-[9px] font-display text-[13px] font-bold key-face"
              >
                {editing ? <IconPencil size={15} /> : monogram(link.title)}
              </span>
              <span className="max-w-[220px] truncate">{link.title}</span>
            </>
          )
          return (
            <li key={link.id} className="shrink-0">
              {editing ? (
                <button type="button" className={cn(key, 'text-fg-1')} onClick={() => onEdit(link.id)}>
                  <span className="sr-only">Editar</span> {body}
                </button>
              ) : (
                <a href={link.url} target="_blank" rel="noopener noreferrer" className={cn(key, 'text-fg-1')}>
                  {body}
                </a>
              )}
            </li>
          )
        })}
        <li className="shrink-0">
          <button
            type="button"
            aria-label="Novo atalho"
            className={cn(key, 'px-3.5 text-fg-2 hover:text-fg-1')}
            onClick={onNew}
          >
            <IconPlus size={18} />
            {some ? null : 'Novo atalho'}
          </button>
        </li>
        {some ? (
          <li className="shrink-0 self-center pb-1">
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => setEditing(!editing)}
              className={quietButton}
            >
              {editing ? 'Pronto' : 'Editar'} <span className="sr-only">os atalhos</span>
            </button>
          </li>
        ) : null}
      </ul>
    </nav>
  )
}
