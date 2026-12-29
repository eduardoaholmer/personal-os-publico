import { type CSSProperties } from 'react'

import { cn } from '@/lib/cn'

import { type RopePiece } from '../rope'

const percent = (value: number) => `${Math.round(value * 100)}%`

/** A linha passa por trás do botão de hoje (`--now` é a largura dele) e para no meio. */
const TIED = 'mr-[calc(var(--now)/2)]'

function look({ kind, to, fades }: RopePiece, mini: boolean) {
  const tied = to === 0 && !mini
  const fade = fades && cn('rounded-l-none rope-fade', mini && '[--fade:24px]')
  switch (kind) {
    case 'tube':
      return cn(
        'relative overflow-hidden rounded-full rope',
        mini ? 'mx-[0.5px] h-2.5 min-w-[5px]' : cn('ml-px h-6 min-w-[6px]', tied ? TIED : 'mr-px'),
        fade,
      )
    case 'link':
      return cn(
        'rounded-full opacity-60 rope-flat',
        mini ? 'mx-px h-[3px]' : cn('h-[5px]', fades ? 'ml-0' : 'ml-[3px]', tied ? TIED : 'mr-[3px]'),
        fade,
      )
    case 'pause':
      return cn(
        'border-0 border-dotted border-violet-soft/60',
        mini ? 'mx-px border-t-2' : cn('ml-1 border-t-[3px]', tied ? TIED : 'mr-1'),
        fade,
      )
    case 'wait':
      return cn(
        'border-0 border-t-2 border-dashed border-lume/60',
        mini ? 'mx-px' : 'mr-[calc(var(--now)-10px)] ml-[3px]',
      )
    case 'hole':
      return cn('justify-self-center rounded-full bg-fg-1/22', mini ? 'size-1' : 'size-[5px]')
  }
}

/**
 * Os pedaços da corda, um por faixa de dias, para uma grade com uma coluna por dia (`back` dias antes de
 * hoje). Só desenho: a sequência precisa estar escrita ao lado.
 */
export function Rope({
  pieces,
  back,
  mini = false,
  shine,
}: {
  pieces: RopePiece[]
  back: number
  mini?: boolean
  /** Uma luz corre pelo trecho de agora. Outra chave corre de novo. */
  shine?: { key: number; delay: number } | null
}) {
  return pieces.map((piece) => (
    <i
      key={`${piece.kind}${piece.from}`}
      aria-hidden="true"
      className={cn('row-start-1 block self-center', look(piece, mini))}
      style={
        {
          gridColumn: `${piece.from + back + 1} / ${piece.to + back + 2}`,
          '--a': percent(piece.start),
          '--b': percent(piece.end),
        } as CSSProperties
      }
    >
      {shine && piece.kind === 'tube' && piece.live ? (
        <b
          key={shine.key}
          className="absolute inset-0 animate-shine bg-[linear-gradient(90deg,transparent_30%,color-mix(in_srgb,var(--text-1)_85%,transparent)_50%,transparent_70%)] bg-[size:46%_100%] bg-no-repeat"
          style={{ animationDelay: `${shine.delay}ms` }}
        />
      ) : null}
    </i>
  ))
}
