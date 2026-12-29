import { useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

import { VIEW_NAMES, type ViewName } from '../views'
import { count } from '../words'
import { Diamond } from './parts'
import { TickMark } from './Track'

/**
 * Quadro, Roadmap, Documentos, Decisões e, com um repositório, Código. No celular a decisão em aberto vira um
 * ponto roxo; a publicação que falhou continua escrita.
 */
export function ViewTabs({
  shown,
  onShow,
  counts,
  code,
}: {
  shown: ViewName
  onShow: (view: ViewName) => void
  counts: Partial<Record<ViewName, number>>
  /** O que dizer ao lado de Código. `undefined`: o projeto não tem essa aba. */
  code: { text: string; late: boolean } | null | undefined
}) {
  const box = useRef<HTMLDivElement>(null)
  // Com cinco abas, a escolhida pode estar fora da tela no celular.
  useEffect(() => {
    const tab = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (box.current && tab) box.current.scrollLeft = tab.offsetLeft - box.current.offsetLeft - 24
  }, [shown, code])
  return (
    <div
      ref={box}
      role="group"
      aria-label="Ver o projeto como"
      className="no-scrollbar flex overflow-x-auto p-0.5 max-md:w-full md:gap-1"
    >
      {(Object.keys(VIEW_NAMES) as ViewName[]).map((view) => {
        if (view === 'codigo' && code === undefined) return null
        const n = counts[view]
        return (
          <button
            key={view}
            type="button"
            aria-pressed={view === shown}
            onClick={() => onShow(view)}
            className={cn(
              'flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-[5px] rounded-full border-0 px-[7px] font-display text-[13.5px] font-semibold tracking-[-0.01em] transition-colors duration-(--dur-hover) focus-visible:shadow-focus max-md:flex-auto md:gap-2 md:px-[15px] md:text-[14.5px]',
              view === shown
                ? 'bg-fill-active text-fg-1 inset-ring inset-ring-line-strong'
                : 'bg-transparent text-fg-2 hover:bg-hover',
            )}
          >
            {VIEW_NAMES[view]}
            {view === 'codigo' ? (
              code ? (
                <>
                  {' '}
                  <span
                    className={cn(
                      'font-sans text-[12.5px] tracking-normal whitespace-nowrap tabular',
                      code.late ? 'font-semibold text-danger-soft' : 'font-medium text-fg-3 max-md:sr-only',
                    )}
                  >
                    {code.text}
                  </span>
                </>
              ) : null
            ) : !n ? null : view === 'decisoes' ? (
              <>
                {' '}
                <i aria-hidden="true" className="size-[7px] rounded-full bg-violet-soft md:hidden" />
                <span className="font-sans text-[12.5px] font-semibold tracking-normal text-violet-soft tabular max-md:sr-only">
                  {count(n, 'aberta', 'abertas')}
                </span>
              </>
            ) : (
              <>
                {' '}
                <span className="font-sans text-[12.5px] font-medium tracking-normal text-fg-3 tabular max-md:sr-only">
                  {n}
                </span>
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** O que cada desenho da estrada quer dizer. */
export const RoadLegend = () => (
  <p className="m-0 ml-auto flex flex-wrap justify-end gap-x-[18px] gap-y-1.5 text-[12.5px] text-fg-3 *:flex *:items-center *:gap-2">
    <span>
      <TickMark kind="done" />
      feita
    </span>
    <span>
      <TickMark kind="open" />
      com prazo
    </span>
    <span>
      <Diamond tone="next" />
      marco
    </span>
  </p>
)
