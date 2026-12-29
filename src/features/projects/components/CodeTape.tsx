import { useRef, useState } from 'react'

import { cn } from '@/lib/cn'
import { useWidth } from '@/lib/useWidth'

import { type Band, bandMark, bandsThatFit, dayWord, strokeHeight } from '../code'
import { type Clock } from '../overview'
import { count } from '../words'

/** Mais que isto e os traços viram um borrão: a lista ao lado traz todos. */
const STROKES = 10

const STROKE: Record<Band['state'], string> = {
  past: 'code-stroke',
  day: 'code-stroke',
  live: 'code-stroke-live',
  running: 'code-stroke-open animate-tape',
  ahead: 'code-stroke-open',
  failed: 'code-stroke-open [--stroke:var(--danger-soft)]',
}
const MARK: Partial<Record<Band['state'], string>> = {
  live: 'font-semibold text-lume',
  failed: 'font-semibold text-danger-soft',
}

/** A fita: da publicação mais antiga à mais nova, com a que está no ar acesa. Cada faixa é um botão. */
export function CodeTape({
  bands,
  picked,
  clock,
  onPick,
}: {
  bands: Band[]
  picked: Band | undefined
  clock: Clock
  onPick: (key: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const width = useWidth(box)
  const shown = bands.slice(-bandsThatFit(width || 560))
  const live = shown.findIndex((one) => one.state === 'live')
  return (
    <div
      ref={box}
      role="group"
      aria-label={
        bands.some((one) => one.state === 'day')
          ? 'Commits por dia, do mais antigo ao mais novo'
          : 'Publicações, da mais antiga à mais nova'
      }
      className="relative flex justify-end gap-[3px] before:absolute before:inset-x-0 before:top-0 before:h-28 before:rounded-[22px] before:code-tape after:absolute after:inset-x-0 after:top-[55px] after:h-0.5 after:bg-code-line max-md:order-4 max-md:mt-5 md:before:h-[148px] md:after:top-[73px]"
    >
      {shown.map((band, i) => {
        const strokes = band.commits.slice(0, STROKES).reverse()
        const wired = live >= 0 && i >= live
        return (
          <button
            key={band.key}
            type="button"
            data-band={band.key}
            aria-pressed={band === picked}
            onClick={() => onPick(band.key)}
            style={{ flex: `${strokes.length} 1 52px`, maxWidth: 90 + strokes.length * 14 }}
            className={cn(
              'group relative flex cursor-pointer flex-col gap-[9px] rounded-[22px] border-0 bg-transparent p-0 text-center focus-visible:shadow-focus',
              band.state === 'running' || band.state === 'ahead' ? 'min-w-[70px]' : 'min-w-[52px]',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'relative flex h-28 items-center justify-center rounded-[20px] px-[9px] transition-colors duration-(--dur-hover) md:h-[148px]',
                wired &&
                  'before:absolute before:top-[calc(50%-1px)] before:-right-[3px] before:left-0 before:z-1 before:h-0.5 before:bg-lume before:opacity-85 before:shadow-lume group-last:before:right-0',
                band === picked ? 'code-picked' : 'group-hover:bg-code-seam',
              )}
            >
              {strokes.map((commit, k) => (
                <i key={commit.sha} className="relative z-1 grid h-full flex-[0_1_12px] place-items-center">
                  <i
                    className={cn('w-[58%] rounded-full', STROKE[band.state])}
                    style={{ height: `${strokeHeight(commit)}%`, animationDelay: `${k * 0.12}s` }}
                  />
                </i>
              ))}
            </span>
            <span className="text-[12.5px] leading-[1.35] whitespace-nowrap text-fg-3 tabular">
              <b className="block font-medium text-fg-2 group-aria-pressed:font-semibold group-aria-pressed:text-fg-1">
                {dayWord(band.day, clock.today)}
              </b>{' '}
              <span className={MARK[band.state]}>
                {band.state === 'day' ? null : bandMark(band, clock)}
                <span className="sr-only">, {count(band.commits.length, 'commit', 'commits')}</span>
                {band.state === 'day' ? <span aria-hidden="true">{band.commits.length}</span> : null}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Sem dados ainda, a fita aparece vazia, no lugar em que vai ficar. */
export const BlankTape = () => (
  <div
    aria-hidden="true"
    className="relative flex h-[84px] gap-[3px] overflow-hidden rounded-[22px] code-tape before:absolute before:inset-x-0 before:top-[calc(50%-1px)] before:h-0.5 before:bg-code-seam max-md:order-4 max-md:mt-5 md:h-[148px]"
  >
    {Array.from({ length: 9 }, (_, i) => (
      <i
        key={i}
        className="flex-1 border-r border-dashed border-code-seam last:border-0 max-md:nth-5:border-0 max-md:nth-[n+6]:hidden"
      />
    ))}
  </div>
)

/** A placa do estúdio: acesa quando há uma versão no ar. O que está acontecendo agora pende dela. */
export function Sign({
  lit,
  wired = false,
  version,
  plaque = null,
}: {
  lit: boolean
  /** A faixa que está no ar aparece na fita: um fio liga as duas. */
  wired?: boolean
  /** Qual versão está no ar. Mudou com a tela aberta, a placa pisca ao acender. */
  version?: number
  plaque?: { text: string; late: boolean } | null
}) {
  const [seen, setSeen] = useState(version)
  const [fresh, setFresh] = useState(false)
  if (version !== seen) {
    setSeen(version)
    setFresh(version !== undefined)
  }
  return (
    <div className="min-w-0 max-md:contents">
      <div className="relative h-[118px] max-md:order-1 md:h-[148px]">
        {lit ? (
          <i
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-[46px] -top-[60px] -bottom-[70px] sign-halo"
          />
        ) : null}
        {wired ? (
          <i
            aria-hidden="true"
            className="absolute top-[calc(50%-1px)] right-[calc(100%-1px)] h-0.5 w-7 bg-lume opacity-85 shadow-lume max-md:hidden min-[73.75rem]:w-9"
          />
        ) : null}
        <div
          role="img"
          aria-label={lit ? 'Placa acesa: no ar' : 'Placa apagada'}
          className="relative h-full rounded-[22px] p-[9px] sign-frame"
        >
          <div
            key={version}
            aria-hidden="true"
            className={cn(
              'sign-glass relative grid h-full place-items-center overflow-hidden rounded-[15px]',
              lit && 'sign-glass-on',
              fresh && 'animate-flicker',
            )}
          >
            <b
              className={cn(
                '-mr-[0.05em] font-display text-[50px] leading-none font-extrabold tracking-[0.05em] whitespace-nowrap min-[73.75rem]:text-[62px]',
                lit ? 'sign-word-on' : 'sign-word',
              )}
            >
              NO AR
            </b>
          </div>
        </div>
      </div>
      {plaque ? (
        <p
          key={plaque.late ? 'late' : 'busy'}
          className={cn(
            'relative m-0 mx-auto mt-3.5 w-max max-w-full origin-[50%_-14px] animate-swing rounded-item px-4 py-2 text-[13px] font-semibold tabular max-md:order-2',
            'before:absolute before:-top-[15px] before:left-[22px] before:h-4 before:w-0.5 before:bg-plaque-string after:absolute after:-top-[15px] after:right-[22px] after:h-4 after:w-0.5 after:bg-plaque-string',
            plaque.late ? 'text-danger-soft plaque-late' : 'text-fg-1 plaque',
          )}
        >
          {plaque.text}
        </p>
      ) : null}
    </div>
  )
}
