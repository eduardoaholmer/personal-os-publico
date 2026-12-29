import { type Ref, useId } from 'react'

import { Led } from '@/components/ui'
import { stageOf } from '@/lib/idea-rules'

import { type IdeaOverview } from '../hooks'
import { count } from '../words'
import { IdeaField } from './parts'

/** A câmera: escreve no visor, ela pisca, e a foto sai pela fenda de baixo. `shots` conta os cliques. */
export function Camera({
  overview,
  shots,
  field,
  slot,
  onAdd,
}: {
  overview: IdeaOverview
  shots: number
  field: Ref<HTMLInputElement>
  slot: Ref<HTMLSpanElement>
  onAdd: (title: string) => void
}) {
  const { open, stuck, home } = overview
  const known = !overview.isPending && !overview.isError
  const planned = open.filter((idea) => stageOf(idea) === 'planned').length
  const parts = [
    planned ? count(planned, 'planejada', 'planejadas') : '',
    stuck.length ? count(stuck.length, 'parada', 'paradas') : '',
  ].filter(Boolean)
  return (
    <section aria-label="Anotar uma ideia" className="@container relative z-2">
      <div className="relative grid grid-cols-[78px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 rounded-[28px] rounded-b-[22px] px-3.5 pt-3.5 pb-[34px] cam @min-[520px]:grid-cols-[124px_minmax(0,1fr)] @min-[520px]:gap-x-6 @min-[520px]:gap-y-1 @min-[520px]:rounded-[34px] @min-[520px]:rounded-b-[26px] @min-[520px]:pt-[18px] @min-[520px]:pr-[22px] @min-[520px]:pb-[38px] @min-[520px]:pl-[18px]">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-5 rounded-b-[22px] cam-foot @min-[520px]:rounded-b-[26px]"
        >
          <span
            ref={slot}
            className="absolute bottom-[5px] left-[18px] h-1.5 w-[134px] rounded-full bg-cam-slot shadow-cam-slot @min-[520px]:left-[34px] @min-[520px]:w-[176px]"
          />
        </span>
        <span
          aria-hidden="true"
          className="absolute top-0 left-[39px] flex h-[60px] w-7 opacity-85 *:flex-1 @min-[520px]:bottom-5 @min-[520px]:left-[62px] @min-[520px]:h-auto @min-[520px]:w-9"
        >
          <span className="bg-cyan" />
          <span className="bg-accent" />
          <span className="bg-violet" />
          <span className="bg-magenta" />
        </span>
        <span
          key={shots}
          aria-hidden="true"
          className={`absolute top-[18px] right-[22px] h-[34px] w-[58px] rounded-[10px] opacity-85 cam-flash @max-[620px]:hidden @min-[700px]:w-[74px] ${shots ? 'animate-burst' : ''}`}
        />
        <Lens />
        <div className="relative flex min-w-0 items-center gap-3 @min-[520px]:gap-[18px]">
          <span className="shrink-0 rounded-item bg-cam-viewer px-2.5 py-[7px] shadow-cam-viewer @min-[520px]:-my-0.5 @min-[520px]:px-3 @min-[520px]:py-[9px]">
            <Led text={known ? String(open.length) : '0'} className="h-8 @min-[520px]:h-[42px]" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 font-display text-[15.5px] leading-tight font-medium tracking-[-0.02em] text-fg-2 @min-[520px]:text-[18px]">
              {known ? <span className="sr-only">{open.length} </span> : null}
              {known && open.length === 1 ? 'ideia' : 'ideias'}{' '}
              <strong className="font-semibold text-fg-1">no varal</strong>
            </p>
            {known && open.length ? (
              <p className="m-0 text-[12.5px] text-fg-2 @min-[520px]:text-[13.5px]">
                {parts.length ? parts.join(', ') : 'Nenhuma parada'}.
              </p>
            ) : null}
          </div>
        </div>
        <IdeaField
          ref={field}
          home={home?.name}
          onAdd={onAdd}
          className="relative @max-[520px]:col-span-2 @min-[520px]:col-start-2"
        />
      </div>
    </section>
  )
}

function Lens() {
  const id = useId()
  const [body, glass, metal] = [`${id}b`, `${id}g`, `${id}m`]
  return (
    <svg
      viewBox="0 0 124 124"
      aria-hidden="true"
      className="relative size-[78px] drop-shadow-[0_12px_12px_rgba(0,0,0,0.55)] @min-[520px]:row-span-2 @min-[520px]:size-[124px]"
    >
      <defs>
        <radialGradient id={body} cx=".36" cy=".28" r=".9">
          <stop offset="0" stopColor="var(--lens-body-1)" />
          <stop offset=".5" stopColor="var(--lens-body-2)" />
          <stop offset="1" stopColor="var(--lens-body-3)" />
        </radialGradient>
        <radialGradient id={glass} cx=".42" cy=".36" r=".72">
          <stop offset="0" stopColor="var(--lens-glass-1)" />
          <stop offset=".34" stopColor="var(--lens-glass-2)" />
          <stop offset=".72" stopColor="var(--lens-glass-3)" />
          <stop offset="1" stopColor="var(--lens-glass-4)" />
        </radialGradient>
        <linearGradient id={metal} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--lens-metal-1)" />
          <stop offset=".45" stopColor="var(--lens-metal-2)" />
          <stop offset="1" stopColor="var(--lens-metal-3)" />
        </linearGradient>
      </defs>
      <circle cx="62" cy="62" r="61" fill={`url(#${body})`} />
      <g fill="none" stroke="var(--lens-rim)">
        <circle cx="62" cy="62" r="60" strokeOpacity=".4" strokeWidth="1.5" />
        {Array.from({ length: 40 }, (_, i) => (
          <path
            key={i}
            d="M62 5.5v4.5"
            strokeOpacity={i % 5 ? 0.24 : 0.7}
            strokeWidth="1.3"
            transform={`rotate(${i * 9} 62 62)`}
          />
        ))}
      </g>
      <circle cx="62" cy="62" r="49" fill="var(--lens-ring)" />
      <circle cx="62" cy="62" r="46" fill="none" stroke={`url(#${metal})`} strokeWidth="4" />
      <circle cx="62" cy="62" r="38" fill={`url(#${glass})`} />
      <circle
        cx="62"
        cy="62"
        r="25"
        fill="none"
        stroke="var(--lens-rim)"
        strokeOpacity=".2"
        strokeWidth="2"
      />
      <circle cx="62" cy="62" r="14" fill="var(--lens-glass-4)" />
      <path
        d="M36 50a29 29 0 0 1 25-17c4 0 4 5 0 6a24 24 0 0 0-18 14c-2 4-8 2-7-3z"
        className="fill-white/60"
      />
      <ellipse
        cx="78"
        cy="79"
        rx="8"
        ry="4.5"
        transform="rotate(-42 78 79)"
        fill="var(--lens-pink)"
        fillOpacity=".5"
      />
      <circle cx="72" cy="86" r="2.5" fill="var(--lens-cyan)" fillOpacity=".7" />
    </svg>
  )
}
