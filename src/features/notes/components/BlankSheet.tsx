import { useId, useRef, useState } from 'react'

import { cn } from '@/lib/cn'

import { clearDraft, readDraft, writeDraft } from '../drafts'
import { quietButton } from './parts'

/** O que está na folha e ainda não virou nota: volta para ela se a aba fechar no meio da frase. */
const DRAFT = 'folha-em-branco'

type Props = {
  /** Embaixo: "Salva sozinha" ou "Vai para Reuniões". */
  hint: string
  placeholder: string
  /** Fica baixa até receber o toque (celular, com notas embaixo). */
  low?: boolean
  onKeep: (text: string) => void
  onOpen: (text: string) => void
  className?: string
}

/** A folha em branco: escrever e sair já guarda. A primeira linha vira o título. */
export function BlankSheet({ hint, placeholder, low = false, onKeep, onOpen, className }: Props) {
  const hintId = useId()
  const [text, setText] = useState(() => readDraft(DRAFT)?.content ?? '')
  const field = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(text)

  function write(value: string) {
    latest.current = value
    setText(value)
    if (value.trim()) writeDraft(DRAFT, { title: '', content: value })
    else clearDraft(DRAFT)
  }

  /** Esvazia a folha e devolve o que estava nela. */
  function take() {
    const value = latest.current
    write('')
    return value
  }

  const empty = !text
  return (
    <div
      className={cn(
        'group/blank relative flex min-w-0 cursor-text flex-col overflow-hidden rounded-[18px] note-blank md:rounded-[20px]',
        className,
      )}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        // Trocar de janela não tira o cursor daqui: a frase continua quando a pessoa volta.
        if (document.activeElement === field.current) return
        if (latest.current.trim()) onKeep(take())
      }}
    >
      {empty ? (
        <i
          aria-hidden="true"
          className="pointer-events-none absolute top-[18px] left-[17px] h-[18px] w-0.5 animate-caret bg-lume shadow-lume group-focus-within/blank:hidden"
        />
      ) : null}
      <textarea
        ref={field}
        aria-label="Escrever uma nota nova"
        aria-describedby={hintId}
        value={text}
        placeholder={placeholder}
        onChange={(event) => write(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey)))
            event.currentTarget.blur()
        }}
        className={cn(
          'w-full flex-1 resize-none border-0 bg-transparent px-[17px] pt-[15px] text-[16px] leading-[1.55] text-fg-1 caret-lume outline-none first-line:font-semibold placeholder:font-normal placeholder:text-fg-2 focus-visible:shadow-none md:text-[15px]',
          empty && 'not-focus:indent-[9px]',
          low && (empty ? 'h-[56px] focus:h-[128px]' : 'h-[128px]'),
        )}
      />
      <div
        className={cn(
          'flex min-h-11 items-center pr-1.5 pb-1 pl-[17px] text-[12.5px] text-fg-3',
          low && empty && 'hidden group-focus-within/blank:flex',
        )}
      >
        <span id={hintId} className="truncate">
          {hint}
        </span>
        <button
          type="button"
          // Com o cursor ainda na folha: tirar o foco guardaria a nota antes de ela abrir.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onOpen(take())}
          className={cn(quietButton, 'ml-auto')}
        >
          Abrir página
        </button>
      </div>
    </div>
  )
}
