import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react'

import { Button, ButtonLink, IconExternal, isCalm, Pane, PaneTitle } from '@/components/ui'
import { cn } from '@/lib/cn'
import { localDateKey, shortDate } from '@/lib/dates'
import { seedOf } from '@/lib/draws'

import { tonesOf } from '../cover'
import { type LibraryOverview } from '../hooks'
import { domainOf } from '../links'
import { mediumIn, openedOn } from '../pile'
import { type SavedLink } from '../types'
import { MEDIA, monthName, spineText } from '../words'

/** O que já foi lido, em pé na estante, e a linha que ficou de cada um. */
export function Bookcase({
  overview,
  picked,
  jump,
  arrived,
  onPick,
  onWrite,
  onBack,
}: {
  overview: LibraryOverview
  picked: string | undefined
  /** Quem vem da busca por um já lido cai direto nele. */
  jump: boolean
  /** O que acabou de ser lido: desce para o lugar dele. */
  arrived: string | null
  onPick: (id: string) => void
  onWrite: (link: SavedLink) => void
  onBack: (link: SavedLink) => void
}) {
  const { shelf, today, timeZone } = overview
  const row = useRef<HTMLDivElement>(null)
  const read = shelf.flatMap((month) => month.links)
  const chosen = read.find((link) => link.id === picked)
  const open = chosen ?? openedOn(shelf)
  const last = read.at(-1)?.id

  // A estante abre no mês atual, que fica na ponta direita.
  useLayoutEffect(() => {
    if (row.current) row.current.scrollLeft = row.current.scrollWidth
  }, [last])
  const wanted = chosen?.id
  useEffect(() => {
    if (!wanted) return
    const spine = row.current?.querySelector<HTMLElement>(`[data-spine="${wanted}"]`)
    const box = row.current?.getBoundingClientRect()
    const at = spine?.getBoundingClientRect()
    if (!spine || !box || !at || (at.left >= box.left && at.right <= box.right)) return
    row.current?.scrollBy({ left: at.left - box.left - box.width / 2 })
  }, [wanted])
  const landing = jump ? wanted : undefined
  useEffect(() => {
    if (landing) row.current?.scrollIntoView?.({ block: 'center' })
  }, [landing])
  useLayoutEffect(() => {
    if (!arrived || isCalm()) return
    row.current
      ?.querySelector(`[data-spine="${arrived}"]`)
      ?.animate?.([{ translate: '0 -90px', opacity: 0 }, { opacity: 1 }], {
        duration: 520,
        easing: 'cubic-bezier(0.3, 0.9, 0.4, 1)',
      })
  }, [arrived])

  const first = shelf[0]
  if (!first || !open) return null
  const day = shortDate(localDateKey(new Date(open.read_at as string), timeZone), Number(today.slice(0, 4)))
  return (
    <Pane aria-label="Estante" className="gap-0!">
      <PaneTitle side={`${read.length} desde ${monthName(first.month, today)}`}>Estante</PaneTitle>
      <div
        ref={row}
        className="-mx-[18px] no-scrollbar overflow-x-auto overflow-y-hidden px-[18px] pt-[22px] md:-mx-[22px] md:px-[22px]"
      >
        <div className="flex w-max min-w-full gap-[26px]">
          {shelf.map(({ month, links }) => (
            <section
              key={month}
              aria-label={`Lidos em ${monthName(month, today)}`}
              className="group/month flex flex-col last:flex-1"
            >
              <ul className="m-0 flex h-[242px] list-none items-end gap-[3px] p-0">
                {links.map((link) => (
                  <li key={link.id} className="flex">
                    <Spine
                      link={link}
                      color={overview.spaces.get(link.workspace_id)?.color ?? 'blue'}
                      open={link.id === open.id}
                      onPick={onPick}
                    />
                  </li>
                ))}
              </ul>
              <h3 className="-mr-[26px] mb-0 py-2.5 pr-[26px] pl-0.5 text-[13px] font-medium whitespace-nowrap text-fg-2 bookcase-foot group-first/month:-ml-[22px] group-first/month:pl-6 group-last/month:-mr-[22px]">
                {monthName(month, today).replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'))}
              </h3>
            </section>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-4 pt-[22px] pb-0.5">
        <div className="flex min-w-0 flex-col gap-2" aria-live="polite">
          {open.takeaway ? (
            <blockquote className="m-0 max-w-[34ch] font-display text-[20px] leading-[1.32] font-medium tracking-[-0.025em] wrap-anywhere md:text-[23px]">
              {open.takeaway}
            </blockquote>
          ) : null}
          <p className="m-0 text-[14px] wrap-anywhere text-fg-2">
            <strong className="font-semibold text-fg-1">{open.title}</strong>, {domainOf(open.url)},{' '}
            {MEDIA[mediumIn(open)].done.toLocaleLowerCase('pt-BR')} em {day}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="glass" onClick={() => onWrite(open)}>
            {open.takeaway ? 'Mudar a linha' : 'Escrever o que ficou'}
          </Button>
          <Button variant="glass" onClick={() => onBack(open)}>
            Pôr na banca de novo
          </Button>
          <ButtonLink variant="glass" href={open.url}>
            Abrir
            <IconExternal size={16} />
            <span className="sr-only">em outra aba: {open.title}</span>
          </ButtonLink>
        </div>
      </div>
    </Pane>
  )
}

function Spine({
  link,
  color,
  open,
  onPick,
}: {
  link: SavedLink
  color: Parameters<typeof tonesOf>[1]
  open: boolean
  onPick: (id: string) => void
}) {
  const tones = tonesOf(link.id, color)
  return (
    <button
      type="button"
      data-spine={link.id}
      aria-pressed={open}
      aria-label={`${link.title}${link.takeaway ? ', com o que ficou' : ''}`}
      onClick={() => onPick(link.id)}
      style={
        {
          '--ground': tones.ground,
          '--ink': tones.ink,
          '--band': tones.first,
          height: 192 + (seedOf(link.id) % 32),
        } as CSSProperties
      }
      className={cn(
        'relative flex w-11 cursor-pointer items-center justify-center book-spine border-0 p-0',
        'transition-[translate,box-shadow] duration-(--dur-control) ease-glass focus-visible:cover-focus',
        open ? '-translate-y-3.5 cover-now' : 'hover:-translate-y-1.5',
      )}
    >
      <span className="mt-3 max-h-[calc(100%-52px)] max-w-9 overflow-hidden text-center font-display text-[12.5px] leading-tight font-[650] tracking-[-0.01em] [writing-mode:vertical-rl]">
        {spineText(link.title)}
      </span>
      {link.takeaway ? (
        <span
          aria-hidden="true"
          className="absolute bottom-[5px] h-[9px] font-serif text-[18px] leading-3 font-extrabold"
        >
          “
        </span>
      ) : null}
    </button>
  )
}
