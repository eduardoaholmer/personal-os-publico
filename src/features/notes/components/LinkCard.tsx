import { useId, useState } from 'react'

import { type Anchor, fieldClass, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Linkable, type LinkOption, optionId, optionsFor } from '../linkables'
import { LinkList } from './LinkPicker'

type Props = {
  open: boolean
  anchor: Anchor
  all: Linkable[]
  noteId: string
  onClose: () => void
  onChoose: (option: LinkOption) => void
}

/** "Ligar a": o mesmo do `[[`, para quem prefere um botão. */
export function LinkCard({ open, anchor, onClose, ...search }: Props) {
  return (
    <Popover open={open} anchor={anchor} onClose={onClose} title="Ligar a" quiet>
      <Search {...search} />
    </Popover>
  )
}

function Search({ all, noteId, onChoose }: Pick<Props, 'all' | 'noteId' | 'onChoose'>) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const options = optionsFor(all, query, noteId)
  const current = Math.min(index, options.length - 1)
  return (
    <>
      <input
        data-autofocus=""
        role="combobox"
        aria-label="Buscar tarefa, projeto ou nota"
        aria-expanded={options.length > 0}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={options.length ? optionId(id, current) : undefined}
        value={query}
        autoComplete="off"
        placeholder="Tarefa, projeto ou nota"
        onChange={(event) => {
          setQuery(event.target.value)
          setIndex(0)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const step = event.key === 'ArrowDown' ? 1 : -1
            setIndex((current + step + options.length) % Math.max(options.length, 1))
          }
          const chosen = options[current]
          if (event.key === 'Enter' && chosen) {
            event.preventDefault()
            onChoose(chosen)
          }
        }}
        className={cn(fieldClass, 'min-h-12')}
      />
      <div className="-mx-2">
        <LinkList
          id={id}
          options={options}
          index={current}
          onChoose={onChoose}
          empty="Nada para ligar ainda."
        />
      </div>
    </>
  )
}
