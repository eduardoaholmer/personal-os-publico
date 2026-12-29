import { isCalm } from '@/components/ui'

/** Uma cópia da bolinha sobe (voltou para o lugar) ou cai (excluída de vez). A de verdade já saiu da lista. */
export function leave(keys: string[], way: 'up' | 'down') {
  if (isCalm()) return
  for (const ball of document.querySelectorAll<HTMLElement>('[data-ball]')) {
    if (!keys.includes(ball.dataset.ball ?? '') || !ball.animate) continue
    const copy = ball.cloneNode(true) as HTMLElement
    delete copy.dataset.ball
    copy.setAttribute('aria-hidden', 'true')
    copy.inert = true
    ball.closest('[data-scene]')?.append(copy)
    const to = way === 'up' ? 'translateY(-150px) scale(1.25)' : 'translateY(170px) scale(0.5)'
    copy
      .animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: to, opacity: 0 },
        ],
        {
          duration: 520,
          // Esvaziando, elas não caem todas ao mesmo tempo.
          delay: keys.length > 1 ? Math.random() * 260 : 0,
          easing: way === 'up' ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.5, 0, 0.9, 0.6)',
          fill: 'both',
        },
      )
      .finished.catch(() => {})
      .finally(() => copy.remove())
  }
}
