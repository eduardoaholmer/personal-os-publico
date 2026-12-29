import { type ReactNode, useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

export type SheetProps = {
  open: boolean
  onClose: () => void
  /** Nome acessível do painel. */
  label: string
  children: ReactNode
  /** Painel largo no computador, para formulários com colunas. */
  wide?: boolean
  /** No celular, sobe de baixo só até onde precisa, com a tela aparecendo atrás. */
  low?: boolean
  className?: string
}

/**
 * Painel modal: tela inteira no celular (ou uma folha que sobe de baixo, com `low`), coluna à direita a partir de 768 px.
 * Usa `<dialog>`, que prende o foco, fecha com Esc e deixa o resto inerte. O campo com `data-autofocus` abre com o cursor.
 */
export function Sheet({ open, onClose, label, children, wide, low, className }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc já fecha o <dialog>; o clique no fundo é só um atalho de ponteiro
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className={cn(
        'm-0 w-full max-w-none bg-transparent p-0 text-fg-1 backdrop:bg-bg/70 open:flex',
        low ? 'max-md:mt-auto max-md:h-fit max-md:max-h-[88dvh] md:h-dvh md:max-h-none' : 'h-dvh max-h-none',
        'md:ml-auto md:p-3',
        wide ? 'md:w-[min(820px,94vw)]' : 'md:w-[min(460px,90vw)]',
        className,
      )}
    >
      {open ? children : null}
    </dialog>
  )
}
