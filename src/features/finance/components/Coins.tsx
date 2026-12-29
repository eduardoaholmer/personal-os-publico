import { cn } from '@/lib/cn'

import { coinsIn } from '../days'
import { CASH, type Cash } from './cash'

export const Dot = ({ cash, className }: { cash: Cash; className?: string }) => (
  <span
    aria-hidden="true"
    className={cn('inline-block size-[9px] shrink-0 rounded-full cash-dot', CASH[cash], className)}
  />
)

/** Uma moeda pequena, para legendas e listas. */
export const MiniCoin = ({ cash }: { cash: Cash | 'none' }) => (
  <span
    aria-hidden="true"
    className={cn('h-[7px] w-4 shrink-0', cash === 'none' ? 'coin-hole' : cn('coin', CASH[cash]))}
  />
)

const MIN_PIECE = 2.4

/** Um valor em moedas, de baixo para cima. A última pode ser um pedaço. */
export function Coins({
  cents,
  worth,
  height,
  className,
  entry,
  most = Infinity,
}: {
  cents: number
  worth: number
  /** De uma moeda inteira. */
  height: number
  className: string
  /** O lançamento que elas são, para a moeda nova cair. */
  entry?: string
  /** Quantas cabem: o resto passaria do topo. */
  most?: number
}) {
  const { full, rest } = coinsIn(cents, worth)
  const pieces = Array.from({ length: Math.min(full, most) }, () => height)
  if (full < most && rest * height >= MIN_PIECE) pieces.push(rest * height)
  return pieces.map((h, i) => (
    <span key={i} data-entry={entry} className={cn('coin-face', className)} style={{ height: h }} />
  ))
}
