import { isCalm } from '@/components/ui'

const FLY_MS = 380

/** Uma cópia do bilhete vai até o dia que o recebeu. O próximo já está no lugar dele. */
export function fly(slip: HTMLElement | null, target: HTMLElement | null) {
  if (!slip || !target || isCalm()) return
  const from = slip.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  if (!from.width || !to.width) return
  const copy = slip.cloneNode(true) as HTMLElement
  copy.setAttribute('aria-hidden', 'true')
  copy.inert = true
  Object.assign(copy.style, {
    position: 'fixed',
    inset: 'auto',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    transform: 'none',
    transformOrigin: 'center',
    zIndex: '50',
    margin: '0',
    pointerEvents: 'none',
  })
  document.body.append(copy)
  const x = to.left + to.width / 2 - from.left - from.width / 2
  const y = to.top + to.height / 2 - from.top - from.height / 2
  const scale = Math.min(0.9, (to.width * 0.7) / from.width)
  copy
    .animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${x}px, ${y}px) scale(${scale}, ${to.height / from.height})`, opacity: 0.15 },
      ],
      { duration: FLY_MS, easing: 'cubic-bezier(.3,.7,.2,1)' },
    )
    .finished.catch(() => {})
    .finally(() => copy.remove())
}
