import { isCalm } from '@/components/ui'

import { type Launched } from '../hooks'

/** As moedas do que acabou de ser lançado caem nos lugares em que ele conta. */
export function dropCoins(root: HTMLElement, { ids, month, categoryId, cardId }: Launched) {
  if (isCalm()) return
  const spots = [...ids, `${categoryId}_${cardId ? 'card' : 'day'}`, `${cardId}_${month}`]
  const coins = [...root.querySelectorAll<HTMLElement>('[data-entry], [data-fall]')].filter((c) =>
    spots.includes(c.dataset.entry ?? c.dataset.fall ?? ''),
  )
  coins.forEach((coin, i) =>
    coin.animate?.(
      [
        { transform: 'translateY(-46px)', opacity: 0 },
        { transform: 'translateY(3px)', opacity: 1, offset: 0.7 },
        { transform: 'none' },
      ],
      { duration: 460, delay: Math.min(i, 8) * 40, fill: 'backwards', easing: 'cubic-bezier(.3,.7,.3,1)' },
    ),
  )
}
