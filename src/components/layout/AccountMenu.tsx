import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

export type AccountMenuProps = {
  /** Uma ou duas letras do nome ou do e-mail. */
  initials: string
  /** E-mail da conta, mostrado no topo do menu. */
  email?: string
  links: { to: string; label: string; icon: ReactNode; side?: ReactNode }[]
  onSignOut: () => void
  signOutIcon?: ReactNode
  className?: string
}

const itemClass =
  'flex min-h-11 w-full items-center gap-3 rounded-item px-3 text-left text-ui font-medium text-fg-1 no-underline ' +
  'hover:bg-hover focus-visible:shadow-focus [&_svg]:text-fg-3'

/** Botão da conta com menu: Preferências e Sair. Fecha com Esc, clique fora ou ao escolher. */
export function AccountMenu({ initials, email, links, onSignOut, signOutIcon, className }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Conta e preferências"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="grid size-11 cursor-pointer place-items-center rounded-[14px] border border-line-strong bg-linear-135 from-avatar-from to-avatar-to text-[14px] font-semibold text-white focus-visible:shadow-focus md:size-12 md:rounded-[16px]"
      >
        <span aria-hidden="true">{initials}</span>
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute top-[calc(100%+8px)] right-0 z-40 flex w-64 flex-col gap-1 rounded-card p-2 glass-strong"
        >
          {email ? (
            <p className="truncate px-3 pt-1.5 pb-2 text-caption text-fg-3" title={email}>
              {email}
            </p>
          ) : null}
          {links.map((link) => (
            <Link key={link.to} to={link.to} className={itemClass} onClick={() => setOpen(false)}>
              {link.icon}
              {link.label}
              {link.side}
            </Link>
          ))}
          <button
            type="button"
            className={cn(itemClass, 'cursor-pointer border-0 bg-transparent')}
            onClick={() => {
              setOpen(false)
              onSignOut()
            }}
          >
            {signOutIcon}
            Sair
          </button>
        </div>
      ) : null}
    </div>
  )
}
