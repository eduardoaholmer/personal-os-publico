import { type FormEvent, useId, useRef, useState } from 'react'

import { Button, fieldClass, IconPlus } from '@/components/ui'
import { cn } from '@/lib/cn'
import { type ParsedCapture } from '@/lib/parse-capture'

import { PRIORITY_LABELS } from '../types'

/** Ler e guardar texto livre, como na captura rápida. Vem da camada do app. */
export type TaskCapture = {
  parse: (text: string) => ParsedCapture
  whenLabel: (parsed: ParsedCapture) => string | null
  /** `day` é o dia de quem não escreveu nenhum. Devolve o id, ou nada se não deu para guardar. */
  save: (parsed: ParsedCapture, day?: string) => string | undefined
}

type Props = {
  capture: TaskCapture
  onAdd: (parsed: ParsedCapture) => boolean
  label: string
  /** Frases para tocar e experimentar, na primeira tarefa. */
  examples?: string[]
  large?: boolean
  className?: string
}

/** Escrever do seu jeito: "ligar para a gráfica sexta às 10h". Mostra o que entendeu antes de guardar. */
export function AddTask({ capture, onAdd, label, examples, large = false, className }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const parsed = capture.parse(text)
  const read = [
    capture.whenLabel(parsed),
    parsed.priority && PRIORITY_LABELS[parsed.priority.value],
    parsed.workspace?.name,
  ].filter(Boolean)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (parsed.title && onAdd(parsed)) setText('')
    input.current?.focus({ preventScroll: true })
  }

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <form onSubmit={submit} className={cn('flex gap-2.5', large && 'max-w-[680px]')}>
        <label htmlFor={id} className="sr-only">
          Adicionar tarefa
        </label>
        <input
          ref={input}
          id={id}
          value={text}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={label}
          onChange={(event) => setText(event.target.value)}
          className={cn(
            fieldClass,
            'min-w-0 flex-1 rounded-full!',
            large ? 'min-h-[54px]! px-[22px]! text-[16.5px]!' : 'px-[18px]!',
          )}
        />
        <Button
          type="submit"
          variant="icon"
          aria-label="Adicionar"
          className={large ? 'size-[54px]!' : undefined}
        >
          <IconPlus size={18} />
        </Button>
      </form>
      <div aria-live="polite" className="flex flex-wrap gap-1.5 empty:hidden">
        {read.map((part) => (
          <span key={part} className="rounded-full bg-fill-strong px-[11px] py-[5px] text-[13px] text-fg-2">
            {part}
          </span>
        ))}
      </div>
      {examples ? (
        <div className="mt-1.5 flex flex-col gap-2.5">
          <p className="m-0 text-[13.5px] text-fg-3">Toque para experimentar</p>
          <div className="flex flex-wrap gap-2">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setText(example)
                  input.current?.focus()
                }}
                className="min-h-11 cursor-pointer rounded-full border border-line bg-fill px-[15px] text-left text-[13.5px] font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
