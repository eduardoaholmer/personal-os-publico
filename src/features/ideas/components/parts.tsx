import { type FormEvent, type Ref, useEffect, useId, useRef, useState } from 'react'

import { Button, fieldClass, IconPlus } from '@/components/ui'
import { type Space } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useOnceReady } from '@/lib/useOnceReady'
import { answersIn } from '@/lib/idea-rules'

import { stepOf } from '../line'
import { paint } from '../photo'
import { type Idea } from '../types'

/** Os tamanhos da foto, no dobro do que ela ocupa na tela para ficar nítida. */
const SIZES = {
  small: { width: 280, height: 224 },
  frame: { width: 400, height: 264 },
  big: { width: 688, height: 448 },
}

/** A foto da ideia, desenhada pelo app. É enfeite: o título sempre está escrito ao lado. */
export function Photo({
  idea,
  space,
  size = 'small',
  step = stepOf(idea),
  faded = false,
  className,
}: {
  idea: Idea
  space: Space | undefined
  size?: keyof typeof SIZES
  /** Quanto já se revelou, de 0 a 3. */
  step?: number
  /** Parada: a foto desbota. */
  faded?: boolean
  className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { id } = idea
  const color = space?.color ?? 'blue'
  useEffect(() => {
    if (canvas.current) paint(canvas.current, { id, color, step, faded })
  }, [id, color, step, faded])
  return <canvas ref={canvas} aria-hidden="true" {...SIZES[size]} className={cn('block', className)} />
}

/** Três tracinhos: um aceso por resposta. */
export function Bars({ idea, className }: { idea: Idea; className?: string }) {
  const answered = answersIn(idea)
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 gap-[3px]', className)}>
      {[0, 1, 2].map((at) => (
        <span
          key={at}
          className={cn('h-1 w-[9px] rounded-full', at < answered ? 'bg-print-bar-on' : 'bg-print-bar')}
        />
      ))}
    </span>
  )
}

/** Uma linha basta: escreve, Enter, e a ideia está guardada. */
export function IdeaField({
  onAdd,
  ref,
  home,
  small,
  className,
}: {
  onAdd: (title: string) => void
  ref?: Ref<HTMLInputElement>
  /** O espaço em que ela nasce. Enquanto não se sabe, o texto espera no campo. */
  home: string | undefined
  /** Dentro de outro bloco: o botão é só o sinal de mais. */
  small?: boolean
  className?: string
}) {
  const id = useId()
  const [text, setText] = useState('')
  const title = text.replace(/\s+/g, ' ').trim()
  const { ask, cancel } = useOnceReady(Boolean(home), () => {
    if (!title) return
    onAdd(title)
    setText('')
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    ask()
  }
  return (
    <form noValidate onSubmit={submit} className={cn('flex min-w-0 gap-2.5', className)}>
      <label htmlFor={id} className="sr-only">
        Anote uma ideia
      </label>
      <input
        ref={ref}
        id={id}
        autoComplete="off"
        enterKeyHint="done"
        maxLength={300}
        placeholder="Anote uma ideia…"
        value={text}
        aria-describedby={home ? `${id}-espaco` : undefined}
        onChange={(event) => {
          cancel()
          setText(event.target.value)
        }}
        className={cn(
          fieldClass,
          'min-w-0 flex-1 rounded-full! px-[18px]! caret-lume',
          small ? 'h-[46px]' : 'h-[50px] border-cam-field-line! bg-cam-field! text-[16px]!',
        )}
      />
      {home ? (
        <span id={`${id}-espaco`} className="sr-only">
          Entra em {home}.
        </span>
      ) : null}
      {small ? (
        <Button type="submit" variant="icon" aria-label="Guardar ideia">
          <IconPlus size={18} />
        </Button>
      ) : (
        <Button type="submit" className="min-h-[50px]! md:px-6!">
          Guardar
        </Button>
      )}
    </form>
  )
}
