import { cn } from '@/lib/cn'

import { IconCheck } from './icons'

const RADIUS = 11
const AROUND = 2 * Math.PI * RADIUS

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Nome do controle. Dispensável quando `id` é de um `<label>` ao lado. */
  label?: string
  id?: string
  /** De 0 a 1: quanto das partes já foi feito. Vira um arco em volta. Escreva também ao lado. */
  progress?: number
  /** Para a grade da agenda no computador: 28 px de largura e a altura do bloco. */
  small?: boolean
  className?: string
}

/** A bolinha de concluir. É um checkbox, com 44 px de toque. */
export function RoundCheck({ checked, onChange, label, id, progress = 0, small = false, className }: Props) {
  return (
    <span
      className={cn(
        'group/check relative grid shrink-0 place-items-center',
        small ? 'min-h-[22px] w-7' : 'size-11',
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
        className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full focus-visible:shadow-focus"
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none relative grid place-items-center rounded-full',
          small ? 'size-[18px]' : 'size-[26px]',
          checked && 'text-on-step shadow-progress step-up',
        )}
      >
        {checked ? null : (
          <svg
            viewBox="0 0 26 26"
            fill="none"
            strokeWidth={small ? 2.4 : 1.7}
            className="absolute inset-0 -rotate-90"
          >
            <circle cx={13} cy={13} r={RADIUS} className={small ? 'stroke-fg-1/50' : 'stroke-fg-1/30'} />
            {progress > 0 ? (
              <circle
                cx={13}
                cy={13}
                r={RADIUS}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeDasharray={`${AROUND * Math.min(1, progress)} ${AROUND}`}
                className="stroke-link transition-[stroke-dasharray] duration-(--dur-layout) ease-glass"
              />
            ) : null}
          </svg>
        )}
        <IconCheck
          size={small ? 11 : 15}
          className={checked ? undefined : 'opacity-0 transition-opacity group-hover/check:opacity-55'}
        />
      </span>
    </span>
  )
}
