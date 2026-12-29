import { Button, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Insight, type InsightAction } from '../insights'
import { Head } from './parts'

/** "Vale olhar": só aparece quando há algo para decidir. */
export function LookPane({
  insights,
  onAction,
  className,
}: {
  insights: Insight[]
  onAction: (action: InsightAction) => void
  className: string
}) {
  return (
    <Pane aria-label="Vale olhar" className={className}>
      <Head title="Vale olhar" />
      <ul className="m-0 flex list-none flex-col p-0">
        {insights.map(({ key, mark, text, detail, action }) => (
          <li
            key={key}
            className="flex items-center gap-3 border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-9 shrink-0 place-items-center rounded-item bg-fill-strong font-bold',
                mark === '!' ? 'text-warning-fg' : 'text-link',
              )}
            >
              {mark}
            </span>
            <p className="m-0 min-w-0 flex-1 text-[13.5px] leading-snug">
              {text}
              <span className="block text-[13px] text-fg-3">{detail}</span>
            </p>
            {action ? (
              <Button variant="text" size="sm" className="-mr-2" onClick={() => onAction(action.does)}>
                {action.label}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Pane>
  )
}
