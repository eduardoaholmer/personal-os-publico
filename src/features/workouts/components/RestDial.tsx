import { Led } from '@/components/ui'
import { useNow } from '@/lib/useNow'

import { clock } from '../logic'

const TICKS = 60
const LINES = Array.from({ length: TICKS }, (_, i) => {
  const angle = (i / TICKS) * 2 * Math.PI - Math.PI / 2
  const at = (radius: number) => [118 + radius * Math.cos(angle), 118 + radius * Math.sin(angle)] as const
  const [x1, y1] = at(105)
  const [x2, y2] = at(115)
  return { x1, y1, x2, y2 }
})
const SIDE =
  'min-h-14 min-w-14 cursor-pointer rounded-[18px] border-0 bg-fill-strong px-2 text-[14px] font-semibold whitespace-nowrap text-fg-1 inset-ring inset-ring-line-strong hover:bg-fill-active focus-visible:shadow-focus! min-[375px]:min-w-16 min-[375px]:text-[15px] md:min-w-[76px]'

function spoken(total: number) {
  const [min, sec] = [Math.floor(total / 60), total % 60]
  return [
    min ? `${min} ${min === 1 ? 'minuto' : 'minutos'}` : '',
    sec || !min ? `${sec} ${sec === 1 ? 'segundo' : 'segundos'}` : '',
  ]
    .filter(Boolean)
    .join(' e ')
}

/** O tempo de descanso, grande para ler do banco. */
export function RestDial({
  endsAt,
  total,
  onAdd,
}: {
  endsAt: number
  /** Segundos de uma volta inteira. */
  total: number
  onAdd: (seconds: number) => void
}) {
  const now = useNow(250).getTime()
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const lit = total ? Math.min(TICKS, Math.round((left / total) * TICKS)) : 0
  return (
    <div className="flex items-center justify-between gap-2.5 md:justify-center md:gap-[26px]">
      <button type="button" className={SIDE} onClick={() => onAdd(-15)}>
        −15 s <span className="sr-only">de descanso</span>
      </button>
      <div
        role="img"
        aria-label={`Descanso: ${spoken(left)}`}
        className="relative size-[168px] shrink-0 min-[375px]:size-[206px] md:size-[212px] short:size-[158px]"
      >
        <i aria-hidden="true" className="absolute inset-[9%] rounded-full dial" />
        <svg viewBox="0 0 236 236" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
          {LINES.map((line, i) => (
            <line
              key={i}
              {...line}
              strokeWidth={3}
              strokeLinecap="round"
              className={i < lit ? 'stroke-lume' : 'stroke-fill-active'}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[14px] text-fg-2 short:gap-2 short:text-[13px]">
          <Led text={clock(left * 1000)} className="h-9 min-[375px]:h-[46px] short:h-9" />
          <span aria-hidden="true">de descanso</span>
        </div>
      </div>
      <button type="button" className={SIDE} onClick={() => onAdd(15)}>
        +15 s <span className="sr-only">de descanso</span>
      </button>
    </div>
  )
}
