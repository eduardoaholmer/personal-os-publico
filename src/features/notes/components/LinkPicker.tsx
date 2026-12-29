import { useEffect, useId, useState } from 'react'

import { IconCheck, IconNote, IconPlus, IconStudy } from '@/components/ui'
import { cn } from '@/lib/cn'

import { KIND, type Linkable, type LinkOption, optionId, optionsFor } from '../linkables'
import { type Typing } from '../useNoteEditor'
import { ProjectMark } from './parts'

const ICONS = {
  project: <ProjectMark />,
  task: <IconCheck size={16} />,
  note: <IconNote size={16} />,
  course: <IconStudy size={16} />,
  new: <IconPlus size={16} />,
}

/** As opções, com a escolhida pelas setas acesa. */
export function LinkList({
  id,
  options,
  index,
  onChoose,
  empty,
}: {
  id: string
  options: LinkOption[]
  index: number
  onChoose: (option: LinkOption) => void
  empty: string
}) {
  if (!options.length) return <p className="m-0 px-2.5 py-2 text-[13px] text-fg-3">{empty}</p>
  return (
    <div role="listbox" id={id} aria-label="Ligar a" className="flex flex-col">
      {options.map((option, i) => (
        // As setas e o Enter são do campo, que diz qual opção está acesa (aria-activedescendant).
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events
        <div
          key={option.type === 'new' ? 'new' : `${option.type}:${option.id}`}
          id={optionId(id, i)}
          role="option"
          aria-selected={i === index}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChoose(option)}
          className={cn(
            'flex min-h-[46px] cursor-pointer items-center gap-[11px] rounded-item px-2.5 py-1 text-[14px] font-medium',
            i === index ? 'bg-fill-active' : 'hover:bg-hover',
          )}
        >
          <span className="grid w-4 shrink-0 place-items-center text-fg-2">{ICONS[option.type]}</span>
          <span className="truncate">
            {option.type === 'new' ? `Criar tarefa “${option.label}”` : option.label}
          </span>
          {option.type === 'new' ? null : (
            <span
              className={cn('ml-auto text-[12.5px] font-normal', i === index ? 'text-fg-2' : 'text-fg-3')}
            >
              {KIND[option.type]}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

/** A lista que acompanha o `[[`, logo abaixo do cursor. As teclas vêm do editor. */
export function LinkSuggestions({
  typing,
  all,
  noteId,
  field,
  onKeys,
  onChoose,
  onClose,
}: {
  typing: Typing
  all: Linkable[]
  noteId: string
  field: HTMLElement | undefined
  /** Entrega ao editor quem responde às teclas enquanto a lista está aberta. */
  onKeys: (answer: ((key: string) => boolean) | null) => void
  onChoose: (option: LinkOption) => void
  onClose: () => void
}) {
  const id = useId()
  const [picked, setPicked] = useState({ query: typing.query, index: 0 })
  const options = optionsFor(all, typing.query, noteId)
  const index = picked.query === typing.query ? Math.min(picked.index, options.length - 1) : 0

  useEffect(() => {
    onKeys((key) => {
      if (key === 'Escape') onClose()
      else if (key === 'ArrowDown' || key === 'ArrowUp') {
        const step = key === 'ArrowDown' ? 1 : -1
        setPicked({
          query: typing.query,
          index: (index + step + options.length) % Math.max(options.length, 1),
        })
      } else if (key === 'Enter' || key === 'Tab') {
        const option = options[index]
        if (!option) return false
        onChoose(option)
      } else return false
      return true
    })
    return () => onKeys(null)
  })
  // O cursor fica no texto: é ele que diz ao leitor de tela qual opção está acesa.
  useEffect(() => {
    if (!field || !options.length) return
    field.setAttribute('aria-controls', id)
    field.setAttribute('aria-activedescendant', optionId(id, index))
    return () => {
      field.removeAttribute('aria-controls')
      field.removeAttribute('aria-activedescendant')
    }
  }, [field, id, index, options.length])

  return (
    <div
      style={{ top: typing.top, left: typing.left }}
      className="absolute z-10 w-[320px] max-w-[calc(100%-24px)] rounded-card p-1.5 shadow-modal glass-strong"
    >
      <LinkList
        id={id}
        options={options}
        index={index}
        onChoose={onChoose}
        empty="Escreva o nome de uma tarefa, projeto ou nota."
      />
    </div>
  )
}
