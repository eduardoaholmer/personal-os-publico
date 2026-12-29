import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react'

import { isCalm, quietButton, useGlide } from '@/components/ui'
import { cn } from '@/lib/cn'
import { seedOf } from '@/lib/draws'
import { stageOf } from '@/lib/idea-rules'
import { useWidth } from '@/lib/useWidth'

import { type IdeaOverview } from '../hooks'
import { type Idea } from '../types'
import { bornText, quietText, stageText } from '../words'
import { Bars, Photo } from './parts'

/** Uma foto e o respiro ao lado dela. */
const CELL = 172
const ROW = 262
/** O meio do fio fica tantos pontos abaixo das pontas; `at` vai de 0 a 1. */
const sag = (at: number) => 88 * at * (1 - at)

/** O varal: cada ideia é uma foto presa no fio, da mais nova para a mais antiga. */
export function Clothesline({
  ideas,
  picked,
  overview,
  limit,
  fresh,
  slot,
  empty,
  onOpen,
}: {
  ideas: Idea[]
  /** A que está na mão, quando a mão está à vista. */
  picked: string | undefined
  overview: IdeaOverview
  limit: number
  /** A que acabou de sair da câmera. */
  fresh: string | null
  slot: RefObject<HTMLElement | null>
  empty: string
  onOpen: (id: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const across = Math.max(2, Math.floor((useWidth(box) + 10) / CELL))
  const [all, setAll] = useState(false)
  const shown = all ? ideas : ideas.slice(0, limit)
  const rows = Math.max(1, Math.ceil(shown.length / across))
  useGlide(list, shown.map((idea) => idea.id).join(), { item: 'idea' })

  // A foto nova escorrega da fenda da câmera e se pendura.
  useLayoutEffect(() => {
    const print = fresh ? list.current?.querySelector<HTMLElement>(`[data-print="${fresh}"]`) : null
    const from = slot.current?.getBoundingClientRect()
    if (!print?.animate || !from || isCalm()) return
    const to = print.getBoundingClientRect()
    const x = from.left + from.width / 2 - (to.left + to.width / 2)
    const y = from.bottom - to.bottom
    const lean = print.style.getPropertyValue('--lean')
    print.animate(
      [
        { translate: `${x}px ${y}px`, rotate: '0deg', clipPath: 'inset(100% 0 0 0)' },
        { translate: `${x}px ${y + 150}px`, rotate: '0deg', clipPath: 'inset(20% 0 0 0)', offset: 0.42 },
        { translate: '0 6px', rotate: '5deg', clipPath: 'inset(-20px -20px -40px -20px)', offset: 0.68 },
        { rotate: '-3deg', offset: 0.84 },
        { rotate: lean },
      ],
      { duration: 1300, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
    )
  }, [fresh, slot])

  return (
    <div ref={box} className="relative -mt-2.5">
      <Wires rows={rows} />
      {shown.length ? (
        <ul
          ref={list}
          aria-label="Ideias, da mais nova para a mais antiga"
          className="relative m-0 grid list-none auto-rows-[248px] gap-y-3.5 p-0"
          style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}
        >
          {shown.map((idea, i) => (
            <li
              key={idea.id}
              data-idea={idea.id}
              className="flex min-w-0 items-start justify-center"
              style={{ paddingTop: 4 + sag(((i % across) + 0.5) / across) }}
            >
              <Print idea={idea} picked={picked} overview={overview} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="relative m-0 min-h-[180px] px-5 pt-[74px] text-center text-[14.5px] text-fg-2">
          {empty}
        </p>
      )}
      {ideas.length > shown.length ? (
        <button
          type="button"
          className={cn(quietButton, '-ml-1')}
          onClick={() => {
            setAll(true)
            // O foco segue para a primeira que apareceu.
            const next = ideas[shown.length]?.id
            requestAnimationFrame(() =>
              list.current
                ?.querySelector<HTMLElement>(`[data-print="${next}"]`)
                ?.focus({ preventScroll: true }),
            )
          }}
        >
          Ver mais {ideas.length - shown.length}
        </button>
      ) : null}
    </div>
  )
}

function Print({
  idea,
  picked,
  overview,
  onOpen,
}: {
  idea: Idea
  picked: string | undefined
  overview: IdeaOverview
  onOpen: (id: string) => void
}) {
  const space = overview.spaces.get(idea.workspace_id)
  const stuck = overview.stuck.includes(idea)
  const stage = stageOf(idea)
  const lean = ((seedOf(idea.id) % 50) / 11 - 2.2).toFixed(2)
  return (
    <button
      type="button"
      data-print={idea.id}
      aria-pressed={picked === undefined ? undefined : picked === idea.id}
      onClick={() => onOpen(idea.id)}
      style={{ '--lean': `${lean}deg`, '--c': space?.css } as CSSProperties}
      className={cn(
        'relative flex w-[min(158px,100%)] origin-[50%_-6px] rotate-(--lean) cursor-pointer flex-col gap-2 rounded-[5px] border-0 px-[9px] pt-[9px] pb-2.5 text-left text-fg-1 print',
        'transition-[rotate,translate,box-shadow] duration-(--dur-panel) ease-glass hover:translate-y-0.5 hover:rotate-0 focus-visible:shadow-focus',
        'aria-pressed:rotate-0 aria-pressed:print-now aria-pressed:focus-visible:shadow-focus max-[22rem]:w-[132px]',
        stage === 'planned' && 'print-light',
      )}
    >
      <span
        aria-hidden="true"
        className="absolute -top-3.5 left-1/2 z-1 h-[29px] w-[11px] -translate-x-1/2 peg"
      />
      <Photo
        idea={idea}
        space={space}
        faded={stuck}
        className="aspect-[140/112] w-full rounded-[2px] bg-photo-blank"
      />
      <span className="line-clamp-3 min-h-[52px] font-display text-[13.5px] leading-[1.28] font-semibold tracking-[-0.015em] wrap-anywhere max-[22rem]:line-clamp-4 max-[22rem]:text-[12.5px]">
        {idea.title}
      </span>
      <span className="flex items-center gap-2 text-[12px] leading-4 whitespace-nowrap text-fg-2">
        <span className="sr-only">
          , {space?.name}, {stageText(idea).toLocaleLowerCase('pt-BR')},{' '}
        </span>
        {stuck ? (
          <span className="truncate font-semibold text-warning-fg">! {quietText(idea, overview)} parada</span>
        ) : (
          <span className="truncate">{bornText(idea, overview)}</span>
        )}
        <Bars idea={idea} className="ml-auto max-[22rem]:hidden" />
      </span>
    </button>
  )
}

/** Os fios, um por fileira, com a barriga de quem segura peso. */
export const Wires = ({ rows = 1, children }: { rows?: number; children?: ReactNode }) => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0">
    {Array.from({ length: rows }, (_, i) => (
      <svg
        key={i}
        viewBox="0 0 100 34"
        preserveAspectRatio="none"
        className="absolute inset-x-0 h-[34px] w-full overflow-visible"
        style={{ top: i * ROW }}
      >
        <g fill="none">
          <path
            d="M0 3Q50 47 100 3"
            stroke="var(--wire-shade)"
            strokeWidth="4"
            transform="translate(0 2)"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M0 3Q50 47 100 3"
            stroke="var(--wire)"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
    ))}
    {children}
  </div>
)

const PEGS = [
  { at: 8, css: 'var(--cyan)' },
  { at: 17, css: 'var(--blue)' },
  { at: 83, css: 'var(--violet)' },
  { at: 92, css: 'var(--magenta)' },
]

/** O varal sem fotos: o fio e os pregadores à espera. */
export const EmptyLine = ({ children }: { children?: ReactNode }) => (
  <div className="relative -mt-2.5 min-h-[260px]">
    <Wires>
      {PEGS.map(({ at, css }) => (
        <span
          key={at}
          className="absolute -ml-[5.5px] h-[29px] w-[11px] peg"
          style={{ left: `${at}%`, top: sag(at / 100) - 10, '--c': css } as CSSProperties}
        />
      ))}
    </Wires>
    {children}
  </div>
)
