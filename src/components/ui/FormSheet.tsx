import { type FormEvent, type ReactNode } from 'react'

import { Button } from './Button'
import { IconClose } from './icons'
import { Sheet } from './Sheet'

/** Painel com formulário: título, campos e os botões embaixo. */
export function FormSheet({
  title,
  submit,
  onSubmit,
  onDelete,
  deleteLabel = 'Apagar',
  onClose,
  wide,
  children,
}: {
  title: string
  submit: string
  onSubmit: () => void
  onDelete?: () => void
  deleteLabel?: string
  onClose: () => void
  wide?: boolean
  children: ReactNode
}) {
  const Footer = wide ? SheetFooter : PlainFooter
  return (
    <Sheet open onClose={onClose} label={title} wide={wide}>
      <form
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          onSubmit()
        }}
        className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto p-5 glass-strong md:rounded-widget"
      >
        <SheetTitle onClose={onClose}>{title}</SheetTitle>
        {children}
        <Footer>
          <Button type="submit" className="flex-1">
            {submit}
          </Button>
          {onDelete ? (
            <Button variant="danger" onClick={onDelete}>
              {deleteLabel}
            </Button>
          ) : null}
        </Footer>
      </form>
    </Sheet>
  )
}

export function SheetTitle({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="m-0 font-display text-widget max-md:text-panel">{children}</h2>
      <Button variant="icon" size="sm" aria-label="Fechar" onClick={onClose}>
        <IconClose />
      </Button>
    </div>
  )
}

const PlainFooter = ({ children }: { children: ReactNode }) => (
  <div className="mt-auto flex flex-wrap gap-2.5 pt-2">{children}</div>
)

/** Botões presos embaixo, sempre ao alcance do polegar num painel comprido (com `p-5`). */
export const SheetFooter = ({ children }: { children: ReactNode }) => (
  <div className="sticky -bottom-5 z-10 -mx-5 mt-auto -mb-5 flex flex-wrap gap-2.5 border-t border-divider bg-surface-solid px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
    {children}
  </div>
)
