import { type FormEvent, type ReactNode, type RefObject, useState } from 'react'

import { Button, fieldClass } from '@/components/ui'
import { cn } from '@/lib/cn'

import { TextButton } from './parts'

/** O campo de lançar: escreve, Enter, pronto. Embaixo, o que vai acontecer. */
export function LaunchField({
  value,
  field,
  children,
  onChange,
  onSubmit,
  onFields,
}: {
  value: string
  field: RefObject<HTMLInputElement | null>
  /** O que foi entendido. */
  children: ReactNode
  onChange: (value: string) => void
  /** Falso quando falta o valor. */
  onSubmit: () => boolean
  onFields: () => void
}) {
  const [missing, setMissing] = useState(false)
  function submit(event: FormEvent) {
    event.preventDefault()
    setMissing(!onSubmit())
    field.current?.focus()
  }
  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-[7px]">
      <div className="-my-3 flex items-center justify-between gap-3 whitespace-nowrap">
        <label htmlFor="lancar" className="text-[13.5px] text-fg-2">
          O que você gastou?
        </label>
        <TextButton onClick={onFields}>Preencher campos</TextButton>
      </div>
      <div className="flex gap-2.5">
        <input
          ref={field}
          id="lancar"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={200}
          placeholder="mercado 82,40"
          value={value}
          aria-invalid={missing || undefined}
          aria-describedby="leitura"
          onChange={(e) => {
            setMissing(false)
            onChange(e.target.value)
          }}
          className={cn(
            fieldClass,
            'h-[50px] min-w-0 flex-1 rounded-full! px-[18px]! text-[15px]! caret-lume',
          )}
        />
        <Button type="submit" className="min-h-[50px]!">
          Lançar
        </Button>
      </div>
      <p id="leitura" role="status" className="m-0 min-h-[38px] text-[13px] leading-[1.45] text-fg-2">
        {missing ? (
          <span className="font-semibold text-warning-fg">! Falta o valor. Por exemplo: mercado 82,40.</span>
        ) : (
          children
        )}
      </p>
    </form>
  )
}
