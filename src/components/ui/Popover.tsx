import { type ReactNode, useEffect, useId, useLayoutEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

import { IconClose } from './icons'

/** Um elemento, ou qualquer coisa que saiba dizer onde está na tela. */
export type Anchor = {
  readonly current: { getBoundingClientRect: () => Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'> } | null
}

type Props = {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** De onde sai, no computador; sem isso, abre no meio. No celular o painel sobe de baixo. */
  anchor?: Anchor
  /** Ao lado, para não cobrir o que está sendo mudado. Sem isso, embaixo. */
  beside?: boolean
  /** Muda quando o que está atrás mudou de lugar: o painel vai junto. */
  place?: string
  /** Título pequeno, quando o assunto do painel vem logo abaixo. */
  quiet?: boolean
  children: ReactNode
}

const GAP = 8
const SIDE_GAP = 12
const EDGE = 16

/**
 * Escolha rápida presa a um botão: ao lado dele a partir de 768 px, folha que sobe de baixo no
 * celular. É um `<dialog>`: prende o foco, fecha com Esc ou toque fora e devolve o foco ao botão.
 */
export function Popover({
  open,
  onClose,
  title,
  anchor,
  beside = false,
  place: spot,
  quiet = false,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // O <dialog> foca o primeiro controle (Fechar); aqui quem interessa é a primeira opção.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    }
    if (!open && dialog.open) dialog.close()
    if (!open) dialog.style.removeProperty('--x')
  }, [open])

  // Quem tira o painel da tela sem fechá-lo antes também devolve o foco a quem o abriu.
  useLayoutEffect(() => {
    const dialog = ref.current
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    function place() {
      const dialog = ref.current
      if (!dialog) return
      const { offsetWidth: width, offsetHeight: height } = dialog
      const from = anchor?.current?.getBoundingClientRect()
      // O que ele mostra saiu da tela (foi para outra semana): fica onde está.
      if (anchor && !from && dialog.style.getPropertyValue('--x')) return
      const lowest = window.innerHeight - EDGE - height
      const rightmost = window.innerWidth - EDGE - width
      let left = (window.innerWidth - width) / 2
      let top = lowest / 2
      if (from && beside) {
        const right = from.right + SIDE_GAP
        const leftSide = from.left - SIDE_GAP - width
        if (right <= rightmost) left = right
        else if (leftSide >= EDGE) left = leftSide
        top = Math.min(from.top - EDGE, lowest)
      } else if (from) {
        const below = from.bottom + GAP
        const above = from.top - GAP - height
        top = below <= lowest ? below : above >= EDGE ? above : lowest
        left = Math.min(from.right - width + EDGE, rightmost)
      }
      dialog.style.setProperty('--x', `${Math.max(EDGE, left)}px`)
      dialog.style.setProperty('--y', `${Math.max(EDGE, top)}px`)
    }
    // O diálogo só tem tamanho depois do showModal, que é do efeito seguinte.
    const frame = requestAnimationFrame(place)
    // "Mais opções" faz o painel crescer: ele sobe para continuar inteiro na tela.
    const grown = 'ResizeObserver' in window ? new ResizeObserver(place) : null
    if (ref.current) grown?.observe(ref.current)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      grown?.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place)
    }
  }, [open, anchor, beside, spot])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc já fecha o <dialog>; o clique no fundo é só um atalho de ponteiro
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={(event) => {
        // O aviso chega depois; se já abriu de novo, não vale mais.
        if (!event.currentTarget.open) onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="m-0 mt-auto h-fit max-h-[86dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[26px] p-0 text-fg-1 glass-strong transition-[opacity,translate] duration-(--dur-panel) ease-glass backdrop:bg-bg/70 md:inset-auto md:top-(--y) md:left-(--x) md:mt-0 md:max-h-[calc(100dvh-32px)] md:w-[372px] md:rounded-panel md:backdrop:bg-transparent starting:open:translate-y-4 starting:open:opacity-0"
    >
      {open ? (
        <div className="flex flex-col gap-3 px-[18px] pt-[18px] pb-[max(24px,env(safe-area-inset-bottom))] md:pb-[18px]">
          <header className="-my-1 flex items-center justify-between gap-3">
            <h2
              id={titleId}
              className={cn(
                'm-0 flex min-w-0 items-center gap-2',
                quiet ? 'text-[13px] font-medium text-fg-2' : 'font-display text-widget',
              )}
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={onClose}
              className="-mr-1.5 grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg-1 hover:bg-hover focus-visible:shadow-focus"
            >
              <IconClose size={16} />
            </button>
          </header>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}
