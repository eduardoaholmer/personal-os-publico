import { useEffect, useId, useRef, useState } from 'react'

import { IconCheck, IconChevronUpDown } from '@/components/ui'
import { cn } from '@/lib/cn'

import { colorOf } from '../appearance'
import { useActiveWorkspaces, useWorkspaceFilter } from '../hooks'
import { WorkspaceDot } from './WorkspaceDot'

const optionClass =
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-item border-0 bg-transparent px-3 text-left ' +
  'text-ui text-fg-1 hover:bg-hover focus-visible:shadow-focus'

/** Seletor de espaço no topo da sidebar. Muda o mesmo filtro global dos chips. */
export function WorkspaceSwitcher() {
  const { active } = useActiveWorkspaces()
  const { filter, workspace, setFilter } = useWorkspaceFilter()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function choose(value: string) {
    setFilter(value)
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-fill px-3 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus"
      >
        {workspace ? (
          <span aria-hidden="true" className="grid size-[17px] place-items-center">
            <WorkspaceDot color={workspace.color} glow />
          </span>
        ) : (
          <span aria-hidden="true" className="grid grid-cols-[repeat(2,7px)] gap-[3px]">
            {(['cyan', 'blue', 'violet', 'magenta'] as const).map((color) => (
              <span key={color} className={cn('size-[7px] rounded-full', colorOf(color).dot)} />
            ))}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] text-fg-3">Espaço</span>
          <span className="truncate text-ui font-medium">
            {workspace ? workspace.name : 'Todos os espaços'}
          </span>
        </span>
        <IconChevronUpDown size={16} className="shrink-0 text-fg-3" />
      </button>
      {open ? (
        <div
          id={listId}
          role="group"
          aria-label="Escolher espaço"
          className="absolute top-[calc(100%+6px)] right-0 left-0 z-40 flex flex-col gap-0.5 rounded-card p-1.5 glass-strong"
        >
          <button
            type="button"
            aria-pressed={filter === 'all'}
            className={optionClass}
            onClick={() => choose('all')}
          >
            <span className="flex-1">Todos os espaços</span>
            {filter === 'all' ? <IconCheck size={16} className="text-accent" /> : null}
          </button>
          {active.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={filter === w.id}
              className={optionClass}
              onClick={() => choose(w.id)}
            >
              <WorkspaceDot color={w.color} />
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              {filter === w.id ? <IconCheck size={16} className="text-accent" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
