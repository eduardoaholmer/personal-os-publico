import { type FormEvent, useEffect, useRef, useState } from 'react'

import { Button, IconChevronRight, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { tasksCount } from '../labels'
import { type TaskFilters, type ViewId } from '../types'

export type ViewOption = { id: ViewId; label: string; count: number; saved: boolean; filters: TaskFilters }

type Props = {
  views: ViewOption[]
  active: ViewOption
  onChange: (id: ViewId) => void
  suggestedName: string
  onSave: (name: string) => void
  onDelete: (view: ViewOption) => void
}

/** No computador: Todas, Alta, Em andamento e as salvas, numa linha em cima da lista. */
export function ViewFilter({ views, active, onChange, suggestedName, onSave, onDelete }: Props) {
  const [naming, setNaming] = useState(false)
  return (
    <div className="flex flex-col gap-2 max-md:hidden">
      <div role="group" aria-label="Filtro" className="-mx-1.5 flex flex-wrap gap-1">
        {views.map((view) => (
          <button
            key={view.id}
            type="button"
            aria-pressed={view.id === active.id}
            onClick={() => onChange(view.id)}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-0 px-3.5 text-[13.5px] font-medium focus-visible:shadow-focus',
              view.id === active.id ? 'bg-fill-active text-fg-1' : 'bg-transparent text-fg-2 hover:text-fg-1',
            )}
          >
            {view.label} <span className="text-[12.5px] text-fg-3 tabular">{view.count}</span>
          </button>
        ))}
        {naming ? null : (
          <Button variant="text" size="sm" onClick={() => setNaming(true)}>
            Salvar visualização
          </Button>
        )}
      </div>
      {naming ? (
        <SaveView suggested={suggestedName} onSave={onSave} onClose={() => setNaming(false)} />
      ) : (
        <DeleteView view={active} onDelete={onDelete} />
      )}
    </div>
  )
}

/** No celular: um botão no topo com a visualização em uso, que abre as outras. */
export function ViewButton({ views, active, onChange, suggestedName, onSave, onDelete }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [naming, setNaming] = useState(false)

  function close() {
    setOpen(false)
    setNaming(false)
  }

  return (
    <>
      <Button
        ref={button}
        size="sm"
        variant="glass"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Mostrar: ${active.label}`}
        onClick={() => setOpen(true)}
        className="ml-auto max-w-[45%] md:hidden"
      >
        <span className="truncate">{active.label}</span>
        <IconChevronRight size={16} className="shrink-0 rotate-90" />
      </Button>
      <Popover open={open} onClose={close} title="Mostrar" anchor={button}>
        <ul className="m-0 flex list-none flex-col p-0">
          {views.map((view) => (
            <li key={view.id} className="border-t border-divider first:border-t-0">
              <button
                type="button"
                data-autofocus={view.id === active.id ? '' : undefined}
                aria-pressed={view.id === active.id}
                onClick={() => {
                  onChange(view.id)
                  close()
                }}
                className={cn(
                  'flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-control border-0 px-3 text-left text-[15px] font-medium text-fg-1 focus-visible:shadow-focus',
                  view.id === active.id ? 'bg-fill-active' : 'bg-transparent hover:bg-hover',
                )}
              >
                <span className="min-w-0 truncate">{view.label}</span>{' '}
                <span className="shrink-0 text-[13.5px] font-normal text-fg-3 tabular">
                  {tasksCount(view.count)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {naming ? (
          <SaveView
            suggested={suggestedName}
            onSave={(name) => {
              onSave(name)
              close()
            }}
            onClose={() => setNaming(false)}
          />
        ) : (
          <>
            <Button variant="glass" onClick={() => setNaming(true)}>
              Salvar visualização
            </Button>
            <DeleteView
              view={active}
              onDelete={(view) => {
                onDelete(view)
                close()
              }}
            />
          </>
        )}
      </Popover>
    </>
  )
}

const DeleteView = ({ view, onDelete }: { view: ViewOption; onDelete: (view: ViewOption) => void }) =>
  view.saved ? (
    <Button variant="text" size="sm" className="max-w-full self-start" onClick={() => onDelete(view)}>
      <span className="truncate">Excluir “{view.label}”</span>
    </Button>
  ) : null

function SaveView({
  suggested,
  onSave,
  onClose,
}: {
  suggested: string
  onSave: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState(suggested)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    onSave(name.trim())
    onClose()
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <label htmlFor="nome-visualizacao" className="sr-only">
        Nome da visualização
      </label>
      <input
        id="nome-visualizacao"
        value={name}
        maxLength={60}
        placeholder="Nome da visualização"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }}
        ref={input}
        className="min-h-11 min-w-0 flex-1 basis-56 rounded-full border border-line-field bg-field px-4 text-[14px] text-fg-1 outline-none focus:border-accent/60 focus:ring-3 focus:ring-accent/22 sm:max-w-sm"
      />
      <Button type="submit" size="sm" disabled={!name.trim()}>
        Salvar
      </Button>
      <Button type="button" size="sm" variant="text" onClick={onClose}>
        Cancelar
      </Button>
      <span className="basis-full text-[13px] text-fg-3">Guarda o espaço e o filtro escolhidos agora.</span>
    </form>
  )
}
