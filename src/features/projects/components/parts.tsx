import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useId, useState } from 'react'

import { Led, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useOnLeave } from '@/lib/useOnLeave'

import { type Due, type Remaining, type Said } from '../words'

/** A partir daqui cabem a linha do tempo inteira e as quatro colunas, com a barra lateral. */
export const WIDE = '(min-width: 1180px)'

/** A bolinha do espaço. O nome dele vai sempre ao lado. */
export const Dot = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn('inline-block size-[7px] shrink-0 rounded-full', className)} />
)

export type DiamondTone = 'open' | 'next' | 'late' | 'done'
const DIAMOND: Record<DiamondTone, string> = {
  open: 'inset-ring-[1.5px] inset-ring-violet-soft',
  next: 'bg-violet-soft',
  late: 'bg-danger-soft',
  done: 'bg-agenda-bar',
}

/** Marco. Só desenho: o nome e a data vão escritos junto. */
export const Diamond = ({ tone, className }: { tone: DiamondTone; className?: string }) => (
  <i
    aria-hidden="true"
    className={cn('block size-[9px] shrink-0 rotate-45 rounded-[2px]', DIAMOND[tone], className)}
  />
)

export const LateText = ({ children }: { children: ReactNode }) => (
  <span className="font-semibold whitespace-nowrap text-danger-soft">{children}</span>
)

export const DueText = ({ due }: { due: Due }) => (
  <span
    className={cn(
      'whitespace-nowrap tabular',
      due.tone === 'late' && 'font-semibold text-danger-soft',
      due.tone === 'today' && 'font-semibold text-lume',
    )}
  >
    {due.text}
  </span>
)

/** "Faltam 5 tarefas, ! 1 atrasada." */
export const RemainingText = ({ left }: { left: Remaining }) => (
  <>
    {left.text}
    {left.late ? (
      <>
        , <LateText>! {left.late === 1 ? '1 atrasada' : `${left.late} atrasadas`}</LateText>
      </>
    ) : null}
    .
  </>
)

/** Ação dentro de um texto: alinhada com ele, com o alvo de toque inteiro. */
export const TextLink = ({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={cn(quietButton, '-mx-2 self-start', className)} {...props} />
)

/** Um marco citado: o losango e o nome. */
export const MilestoneName = ({ children, short = false }: { children: ReactNode; short?: boolean }) => (
  <span className={cn('inline-flex min-w-0 items-center gap-2', short && 'max-w-[220px]')}>
    <Diamond tone="open" />
    <span className={cn('min-w-0', short ? 'truncate' : 'wrap-anywhere')}>{children}</span>
  </span>
)

/** O número da tela e a frase que ele começa: "9 dias até Site no ar". */
export function Headline({ said, children }: { said: Said; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-[18px] md:gap-[22px]">
      <Led text={said.led} tone={said.tone} className="h-[50px] md:h-16" />
      <div className="flex min-w-0 flex-col gap-0.5 md:gap-1.5">
        <p className="m-0 font-display text-[17px] leading-tight font-medium tracking-[-0.02em] text-fg-2 md:text-[20px]">
          <span className="sr-only">{said.led} </span>
          {said.words}{' '}
          {said.name ? (
            <strong className="font-semibold wrap-anywhere text-fg-1 min-[73.75rem]:block">
              {said.name}
            </strong>
          ) : null}
        </p>
        <p className="m-0 text-[13.5px] text-balance text-fg-2">{children}</p>
      </div>
    </div>
  )
}

/** Um dia que se escreve ou se escolhe. Só vale quando a data está completa. */
export function DateBox({
  label,
  value,
  onSave,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value'> & {
  label: string
  value: string | null
  onSave: (day: string | null) => void
}) {
  const id = useId()
  const [day, setDay] = useState(value ?? '')
  const [seen, setSeen] = useState(value)
  // Mudou por fora ("Desfazer", outro aparelho): o campo acompanha.
  if (value !== seen) {
    setSeen(value)
    setDay(value ?? '')
  }
  const whole = (text: string) => /^2\d{3}-/.test(text)
  return (
    <div className="flex min-h-[58px] w-full max-w-[190px] flex-col justify-center rounded-card border border-line-field bg-field px-3 py-1.5 focus-within:shadow-focus">
      <label htmlFor={id} className="text-[12px] text-fg-3">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={day}
        onChange={(event) => {
          setDay(event.target.value)
          if (whole(event.target.value)) onSave(event.target.value)
        }}
        // Apagar o dia no meio da digitação não tira a data do marco: isso só vale ao sair do campo.
        onBlur={() => {
          if (!day && value) onSave(null)
          else if (day && !whole(day)) setDay(value ?? '')
        }}
        className="min-h-[24px] w-full min-w-0 border-0 bg-transparent p-0 text-left text-[14.5px] text-fg-1 [color-scheme:dark] outline-none focus-visible:shadow-none max-md:text-[16px]"
        {...props}
      />
    </div>
  )
}

/** Nome que se muda no lugar: guarda ao sair do campo ou ao fechar no meio da frase. */
export function NameField({
  label,
  value,
  max = 120,
  onSave,
}: {
  label: string
  value: string
  max?: number
  onSave: (name: string) => void
}) {
  const [text, setText] = useState(value)
  function commit() {
    const name = text.trim()
    if (!name) setText(value)
    else if (name !== value) onSave(name)
  }
  useOnLeave(commit)
  return (
    <textarea
      aria-label={label}
      rows={1}
      maxLength={max}
      value={text}
      onChange={(event) => setText(event.target.value.replace(/\n/g, ' '))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        event.currentTarget.blur()
      }}
      className="-mx-1.5 field-sizing-content resize-none rounded-item border-0 bg-transparent px-1.5 py-1 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] text-fg-1 focus-visible:shadow-focus"
    />
  )
}
