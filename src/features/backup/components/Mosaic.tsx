import { cn } from '@/lib/cn'

import { type Keep } from '../compare'
import { type Cell } from '../summary'

/** Um quadrinho por item, do mais antigo ao mais novo. O que falta é um buraco, com a peça pronta para cair. */
export function Mosaic({ cells, done, keep }: { cells: Cell[]; done: boolean; keep: Keep }) {
  const holes = cells.reduce((total, cell) => total + (cell === 'missing' ? 1 : 0), 0)
  // Poucas peças caem uma a uma; com muitas, a onda toda leva o mesmo tempo.
  const step = Math.min(70, 1400 / Math.max(1, holes))
  const order = cells.reduce<number[]>(
    (list, cell, i) => [...list, (list[i - 1] ?? 0) + (cell === 'missing' ? 1 : 0)],
    [],
  )
  const split = (side: Keep) =>
    side === 'file'
      ? 'linear-gradient(135deg, var(--tile-app) 50%, var(--tile-file) 50%)'
      : 'linear-gradient(135deg, var(--tile-file) 50%, var(--tile-app) 50%)'
  return (
    <div aria-hidden="true" className="flex flex-wrap gap-x-[3px] gap-y-2.5 pt-3">
      {cells.map((cell, i) => (
        <span
          key={i}
          className={cn(
            'relative size-[11px] rounded-[3px]',
            cell === 'missing' && 'inset-ring inset-ring-(--tile-hole-line)',
          )}
          style={{
            background:
              cell === 'same'
                ? 'var(--tile)'
                : cell === 'missing'
                  ? 'var(--tile-hole)'
                  : done
                    ? 'var(--tile-app)'
                    : split(keep),
          }}
        >
          {cell === 'missing' ? (
            <span
              className={cn(
                'absolute inset-0 rounded-[3px] transition-transform duration-500 ease-in',
                !done && '-translate-y-[9px] scale-[1.12]',
              )}
              style={{
                background: 'var(--tile-new)',
                boxShadow: 'var(--tile-glow)',
                transitionDelay: `${Math.round((order[i] ?? 0) * step)}ms`,
              }}
            />
          ) : null}
        </span>
      ))}
    </div>
  )
}
