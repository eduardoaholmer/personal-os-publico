import { type ReactNode, useEffect, useRef } from 'react'

export type SidebarDrawerProps = {
  open: boolean
  onClose: () => void
  children: ReactNode
}

/**
 * Gaveta do tablet: a mesma sidebar num `<dialog>` modal, que já prende o foco,
 * fecha com Esc e deixa o resto da página inerte.
 */
export function SidebarDrawer({ open, onClose, children }: SidebarDrawerProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc já fecha o <dialog>; o clique no fundo é só um atalho de ponteiro
    <dialog
      ref={ref}
      aria-label="Menu"
      onClose={onClose}
      // Toque fora da sidebar (no fundo escurecido) fecha a gaveta.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="m-0 h-dvh max-h-none w-[min(300px,88vw)] max-w-none bg-transparent p-3 text-fg-1 backdrop:bg-bg/70 open:flex"
    >
      {children}
    </dialog>
  )
}
