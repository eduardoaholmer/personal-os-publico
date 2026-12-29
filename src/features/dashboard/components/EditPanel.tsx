import { useEffect, useId, useRef, useState } from 'react'

import { Button, IconArrowDown, IconArrowUp } from '@/components/ui'
import { cn } from '@/lib/cn'

import { moveWidget, toggleWidget, type WidgetEntry, type WidgetId, WIDGETS } from '../layout'

type Props = {
  entries: WidgetEntry[]
  /** Os que estão ligados e ainda não têm o que mostrar. */
  waiting: WidgetId[]
  customized: boolean
  onChange: (entries: WidgetEntry[]) => void
  onReset: () => void
  onClose: () => void
}

const TOOL =
  'grid size-11 shrink-0 cursor-pointer place-items-center rounded-[14px] border-0 bg-transparent text-fg-2 hover:bg-hover focus-visible:shadow-focus aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-transparent'

/** Ordem e visibilidade dos blocos. Não cobre a tela: cada mudança aparece na hora, atrás dele. */
export function EditPanel({ entries, waiting, customized, onChange, onReset, onClose }: Props) {
  const id = useId()
  const done = useRef<HTMLButtonElement>(null)
  const [said, setSaid] = useState('')
  useEffect(() => done.current?.focus(), [])

  function move(widget: WidgetId, delta: -1 | 1) {
    const next = moveWidget(entries, widget, delta)
    if (next === entries) return
    onChange(next)
    const place = next.findIndex((entry) => entry.id === widget) + 1
    setSaid(`${WIDGETS[widget].name}: posição ${place} de ${next.length}`)
  }

  return (
    // Esc fecha de qualquer botão do painel.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="dialog"
      aria-labelledby={id}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[78dvh] flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-modal glass-strong outline-none md:inset-x-auto md:top-[84px] md:right-5 md:bottom-auto md:max-h-[calc(100dvh-110px)] md:w-[360px] md:rounded-widget md:pb-5"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 id={id} className="m-0 font-display text-widget">
          Editar blocos
        </h2>
        <Button ref={done} size="sm" variant="glass" onClick={onClose}>
          Pronto
        </Button>
      </header>
      <p className="m-0 text-[13px] leading-normal text-fg-2">
        O “Agora” fica sempre no topo. O celular guarda a própria ordem.
      </p>
      <ol className="m-0 flex list-none flex-col p-0">
        {entries.map(({ id: widget, hidden }, i) => {
          const { name, when } = WIDGETS[widget]
          return (
            <li
              key={widget}
              className="flex min-h-[52px] items-center gap-1 border-t border-divider py-1 first:border-t-0"
            >
              <span
                className={cn(
                  'min-w-0 flex-1 text-[14.5px] leading-snug font-medium',
                  hidden && 'text-fg-3 line-through',
                )}
              >
                {name}
                {!hidden && when && waiting.includes(widget) ? (
                  <span className="block text-[13px] font-normal text-fg-3">{when}</span>
                ) : null}
              </span>
              <button
                type="button"
                aria-label={`Subir ${name}`}
                aria-disabled={i === 0}
                onClick={() => move(widget, -1)}
                className={TOOL}
              >
                <IconArrowUp size={18} />
              </button>
              <button
                type="button"
                aria-label={`Descer ${name}`}
                aria-disabled={i === entries.length - 1}
                onClick={() => move(widget, 1)}
                className={TOOL}
              >
                <IconArrowDown size={18} />
              </button>
              <button
                type="button"
                aria-label={`${hidden ? 'Mostrar' : 'Esconder'} ${name}`}
                onClick={() => onChange(toggleWidget(entries, widget))}
                className="min-h-11 w-[78px] shrink-0 cursor-pointer rounded-[14px] border-0 bg-transparent p-0 text-[13px] font-medium text-link hover:bg-hover focus-visible:shadow-focus"
              >
                {hidden ? 'Mostrar' : 'Esconder'}
              </button>
            </li>
          )
        })}
      </ol>
      <Button
        variant="text"
        size="sm"
        className="-ml-3.5 self-start"
        disabled={!customized}
        onClick={onReset}
      >
        Voltar ao padrão
      </Button>
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  )
}
