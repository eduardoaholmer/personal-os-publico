import { type ReactNode, useId } from 'react'

import { Pane } from './Pane'

/** Bloco de Preferências: título, o que está valendo agora à direita e os controles. */
export function SettingsPane({
  title,
  now,
  children,
}: {
  title: string
  now?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <Pane aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="m-0 font-display text-widget">
          {title}
        </h2>
        {now ? <span className="shrink-0 text-caption text-fg-2 tabular">{now}</span> : null}
      </div>
      {children}
    </Pane>
  )
}
