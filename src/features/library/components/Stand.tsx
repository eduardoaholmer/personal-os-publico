import { type CSSProperties, type ReactNode, type Ref, useId, useLayoutEffect, useRef, useState } from 'react'

import { Chip, isCalm, Led, quietButton, useGlide } from '@/components/ui'
import { cn } from '@/lib/cn'
import { agoText } from '@/lib/dates'
import { type LinkMedium } from '@/lib/web-links'
import { useWidth } from '@/lib/useWidth'

import { type LibraryOverview } from '../hooks'
import { domainOf } from '../links'
import { mediumIn, waitingDays } from '../pile'
import { type SavedLink } from '../types'
import { MEDIA } from '../words'
import { Cover } from './Cover'
import { LinkField } from './LinkField'

export type StandFilter = 'all' | LinkMedium

/** Uma capa e o respiro ao lado dela. */
const CELL = 164
const GAP = 16

/** A banca: o campo de colar no alto, o toldo, e embaixo o que se mostra. */
export function Stand({
  overview,
  field,
  onAdded,
  children,
}: {
  overview: LibraryOverview
  field: Ref<HTMLInputElement>
  onAdded: (link: { id: string; url: string; isNew: boolean }) => void
  children: ReactNode
}) {
  const { pile, home } = overview
  const known = !overview.isPending && !overview.isError
  return (
    <section
      aria-label="O que está na banca"
      className="@container relative rounded-[26px] rounded-b-[14px] stand"
    >
      <div className="flex flex-col gap-3.5 px-3.5 pt-3.5 pb-4 @min-[600px]:flex-row @min-[600px]:items-center @min-[600px]:gap-[22px] @min-[600px]:px-[22px] @min-[600px]:py-[18px]">
        <div className="flex shrink-0 items-center gap-[18px]">
          <span className="shrink-0 rounded-item bg-cam-viewer px-3 py-[9px] shadow-cam-viewer">
            <Led text={known ? String(pile.length) : '0'} className="h-[34px] @min-[600px]:h-[42px]" />
          </span>
          <p className="m-0 font-display text-[16.5px] leading-tight font-medium tracking-[-0.02em] text-fg-2 @min-[600px]:text-[18px]">
            {known ? <span className="sr-only">{pile.length} </span> : null}
            {known && pile.length === 1 ? 'link' : 'links'}{' '}
            <strong className="font-semibold text-fg-1">na banca</strong>
          </p>
        </div>
        <LinkField ref={field} home={home} onAdded={onAdded} className="flex-1" />
      </div>
      <Awning />
      <div className="relative -mt-[22px] rounded-b-[14px] px-3.5 pt-7 pb-3.5 stand-bay md:px-[22px] md:pt-[30px] md:pb-5">
        {children}
      </div>
    </section>
  )
}

/** O toldo listrado, com um babado por listra. */
function Awning() {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const about = Math.max(7, Math.round((useWidth(box) || 700) / 46))
  const stripes = about % 2 ? about : about + 1
  const [light, dark] = [`${id}l`, `${id}d`]
  return (
    <div ref={box} className="relative z-2 -mx-1.5 md:-mx-2.5">
      <svg
        viewBox={`0 0 ${stripes} 62`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="block h-[54px] w-full awning md:h-[62px]"
      >
        <defs>
          {[light, dark].map((gradient, tone) => (
            <linearGradient key={gradient} id={gradient} x1="0" y1="0" x2="0" y2="1">
              {[0, 0.55, 0.67, 1].map((offset, i) => (
                <stop
                  key={offset}
                  offset={offset}
                  stopColor={`var(--awning-${tone ? 'dark' : 'light'}-${i + 1})`}
                />
              ))}
            </linearGradient>
          ))}
        </defs>
        {Array.from({ length: stripes }, (_, i) => (
          <path
            key={i}
            d={`M${(i * 0.985 + stripes * 0.0075).toFixed(3)} 0h.985L${i + 1} 40a.5 22 0 0 1-1 0z`}
            fill={`url(#${i % 2 ? light : dark})`}
          />
        ))}
      </svg>
    </div>
  )
}

/** As capas em prateleiras, da mais nova para a mais antiga. */
export function Shelves({
  overview,
  filter,
  picked,
  fresh,
  limit,
  onFilter,
  onOpen,
}: {
  overview: LibraryOverview
  filter: StandFilter
  /** A que está na mão, quando a mão está à vista. */
  picked: string | undefined
  /** A que acabou de ser salva: cai na prateleira. */
  fresh: string | null
  /** Quantas prateleiras aparecem antes de "Ver mais". */
  limit: number
  onFilter: (filter: StandFilter) => void
  onOpen: (id: string) => void
}) {
  const { pile } = overview
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const width = useWidth(box)
  const across = Math.max(2, Math.floor((width - 28 + GAP) / CELL))
  const [all, setAll] = useState(false)
  const links = filter === 'all' ? pile : pile.filter((link) => mediumIn(link) === filter)
  const shown = all ? links : links.slice(0, across * limit)
  useGlide(list, shown.map((link) => link.id).join(), { item: 'link' })

  useLayoutEffect(() => {
    if (!fresh || isCalm()) return
    list.current?.querySelector(`[data-link="${fresh}"] [data-cover]`)?.animate?.(
      [
        { translate: '0 -150px', rotate: '-7deg', opacity: 0 },
        { translate: '0 6px', opacity: 1, offset: 0.7 },
        { translate: 'none', opacity: 1 },
      ],
      { duration: 620, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' },
    )
  }, [fresh])

  const filters = (['all', 'read', 'watch', 'listen'] as const)
    .map((id) => ({
      id,
      label: id === 'all' ? 'Tudo' : MEDIA[id].name,
      count: id === 'all' ? pile.length : pile.filter((link) => mediumIn(link) === id).length,
    }))
    .filter(({ id, count }) => count || id === filter)

  return (
    <div ref={box}>
      <div
        role="group"
        aria-label="Que tipo"
        className="-mx-3.5 mb-1 no-scrollbar flex gap-2 overflow-x-auto px-2 py-1 md:flex-wrap"
      >
        {filters.map(({ id, label, count }) => (
          <Chip key={id} pressed={filter === id} onClick={() => onFilter(id)}>
            {label}
            <span className="font-normal text-fg-3 tabular">{count}</span>
          </Chip>
        ))}
      </div>
      {shown.length ? (
        <ul
          ref={list}
          aria-label="Na banca, do mais novo ao mais antigo"
          className="relative isolate -mx-2 my-0 grid list-none gap-x-3 gap-y-4 px-2 py-0 md:-mx-2.5 md:gap-x-4 md:gap-y-[18px] md:px-3.5"
          style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}
        >
          {shown.map((link, i) => (
            <li key={link.id} className="relative flex min-w-0 pt-7">
              {/* A tábua atravessa a prateleira inteira, presa na primeira capa da linha. */}
              {i % across === 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 -left-2 z-1 h-[52px] w-[calc(var(--n)*100%+(var(--n)-1)*12px+16px)] rounded-[5px] shelf-board md:-left-3.5 md:w-[calc(var(--n)*100%+(var(--n)-1)*16px+28px)]"
                  style={{ '--n': across } as CSSProperties}
                />
              ) : null}
              <Item link={link} picked={picked} overview={overview} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 px-5 py-10 text-center text-[14.5px] text-fg-2">Nada deste tipo na banca.</p>
      )}
      {links.length > shown.length ? (
        <button
          type="button"
          className={cn(quietButton, 'mt-1 -ml-2')}
          onClick={() => {
            setAll(true)
            // O foco segue para a primeira que apareceu.
            const next = links[shown.length]?.id
            requestAnimationFrame(() =>
              list.current
                ?.querySelector<HTMLElement>(`[data-link="${next}"]`)
                ?.focus({ preventScroll: true }),
            )
          }}
        >
          Ver mais {links.length - shown.length}
        </button>
      ) : null}
    </div>
  )
}

function Item({
  link,
  picked,
  overview,
  onOpen,
}: {
  link: SavedLink
  picked: string | undefined
  overview: LibraryOverview
  onOpen: (id: string) => void
}) {
  const { spaces, today, timeZone } = overview
  const space = spaces.get(link.workspace_id)
  return (
    <button
      type="button"
      data-link={link.id}
      aria-pressed={picked === undefined ? undefined : picked === link.id}
      onClick={() => onOpen(link.id)}
      className="group flex w-full min-w-0 cursor-pointer flex-col items-center justify-end border-0 bg-transparent p-0 text-fg-1 outline-none"
    >
      <Cover
        link={link}
        space={space}
        className={cn(
          '-mb-[5px] transition-[translate,rotate,box-shadow] duration-(--dur-control) ease-glass',
          'group-focus-visible:cover-focus',
          picked === link.id
            ? '-translate-y-2.5 cover-now'
            : 'group-hover:-translate-y-[7px] group-hover:-rotate-[0.6deg]',
        )}
      />
      <span className="relative z-2 flex h-[52px] w-full flex-col justify-center px-0.5 text-center text-[12.5px] leading-[17px]">
        <span className="sr-only">
          , {MEDIA[mediumIn(link)].to}, {space?.name},{' '}
        </span>
        <span className="truncate">{domainOf(link.url)}</span>{' '}
        <span className="truncate text-[12px] text-fg-2">{agoText(waitingDays(link, today, timeZone))}</span>
      </span>
    </button>
  )
}

/** A banca sem nada: três contornos no lugar das capas. */
export const EmptyStand = ({ title, text }: { title: string; text: string }) => (
  <>
    <Outlines />
    <div className="flex flex-col items-center gap-2.5 px-5 pt-[30px] pb-11 text-center">
      <h2 className="m-0 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] text-balance md:text-[27px]">
        {title}
      </h2>
      <p className="m-0 max-w-[46ch] text-[15.5px] leading-normal text-fg-2">{text}</p>
    </div>
  </>
)

const outline = 'border-[1.5px] border-b-0 border-dashed border-line-strong'
const Outlines = () => (
  <div aria-hidden="true" className="-mx-2 pt-5 md:-mx-2.5">
    <div className="flex items-end justify-center gap-4 md:gap-[30px]">
      <span className={cn(outline, 'h-[94px] w-[72px] rounded-t-[4px] md:h-[124px] md:w-24')} />
      <span className={cn(outline, 'h-[70px] w-[100px] rounded-t-[9px] md:h-[90px] md:w-[132px]')} />
      <span className={cn(outline, 'size-20 rounded-t-[4px] md:size-[104px]')} />
    </div>
    <span className="block h-4 rounded-[5px] shelf-board" />
  </div>
)

/** Enquanto carrega: o toldo já está no lugar, com as prateleiras vazias. */
export const BareShelves = () => (
  <div
    role="group"
    aria-label="Carregando a biblioteca"
    aria-busy="true"
    className="flex flex-col gap-[18px]"
  >
    {[0, 1].map((row) => (
      <span key={row} className="-mx-2 flex h-[236px] items-end md:-mx-2.5">
        <span className="h-[52px] w-full rounded-[5px] shelf-board" />
      </span>
    ))}
  </div>
)
