import { type ReactNode, useState } from 'react'

import { formatNumber } from '../logic'

type Props = {
  value: number
  /** Como o número aparece. Tocar nele abre o teclado. */
  children: ReactNode
  unit: string
  /** Nome do valor no campo ("Repetições"). */
  label: string
  /** Nome do passo nos botões ("uma repetição", "2 kg"). */
  stepLabel: string
  step: number
  max: number
  /** Aceita vírgula. */
  decimal?: boolean
  onChange: (value: number) => void
}

const BUTTON =
  'grid h-16 w-full cursor-pointer place-items-center rounded-[19px] border-0 bg-fill-strong p-0 text-[28px] leading-none text-fg-1 inset-ring inset-ring-line-strong hover:bg-fill-active active:scale-96 focus-visible:shadow-focus! short:h-[52px]'

/** Número com − e + de 64 px, para o polegar no meio do treino. */
export function Stepper({
  value,
  children,
  unit,
  label,
  stepLabel,
  step,
  max,
  decimal = false,
  onChange,
}: Props) {
  const [typed, setTyped] = useState<string | null>(null)
  const clamp = (n: number) => Math.min(max, Math.max(0, Math.round(n * 100) / 100))

  function type(text: string) {
    setTyped(text)
    const parsed = Number(text.replace(',', '.'))
    if (text.trim() && Number.isFinite(parsed)) onChange(clamp(decimal ? parsed : Math.round(parsed)))
  }

  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_64px] items-center rounded-[24px] bg-bg/60 p-1.5 inset-ring inset-ring-line short:p-[5px]">
      <button
        type="button"
        aria-label={`Menos ${stepLabel}`}
        className={BUTTON}
        onClick={() => onChange(clamp(value - step))}
      >
        −
      </button>
      <label className="relative flex h-16 min-w-0 cursor-text items-center justify-center gap-3 px-1.5 text-[15px] text-fg-2 short:h-[52px]">
        {children}
        <span aria-hidden="true" className="shrink-0">
          {unit}
        </span>
        <input
          aria-label={label}
          type="text"
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={typed ?? formatNumber(value)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => type(event.target.value)}
          onBlur={() => setTyped(null)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          className="absolute inset-x-2 inset-y-1 rounded-[14px] border border-lume-line bg-surface-solid p-0 text-center font-display text-[34px] font-semibold text-fg-1 tabular opacity-0 outline-none focus:opacity-100 focus-visible:shadow-none"
        />
      </label>
      <button
        type="button"
        aria-label={`Mais ${stepLabel}`}
        className={BUTTON}
        onClick={() => onChange(clamp(value + step))}
      >
        +
      </button>
    </div>
  )
}
