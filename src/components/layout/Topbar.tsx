import { type ReactNode } from 'react'

import { Button, IconMenu } from '@/components/ui'
import { cn } from '@/lib/cn'

export type TopbarProps = {
  /** Abre a gaveta de navegação (só no tablet). */
  onOpenMenu: () => void
  /** Busca que abre o ⌘K. */
  search?: ReactNode
  /** Indicador compacto de sincronização (abaixo de 1024 px, onde a sidebar não está à vista). */
  status?: ReactNode
  /** Ações à direita: Capturar e conta. */
  actions?: ReactNode
  className?: string
}

export function Topbar({ onOpenMenu, search, status, actions, className }: TopbarProps) {
  return (
    <header className={cn('flex items-center gap-2.5 md:gap-3', className)}>
      {/* Visibilidade no contêiner: no botão, "hidden" disputaria com o inline-flex dele. */}
      <div className="hidden md:block lg:hidden">
        <Button variant="icon" aria-label="Abrir menu" onClick={onOpenMenu}>
          <IconMenu size={20} />
        </Button>
      </div>
      {search ? (
        <div className="hidden min-w-0 flex-[1_1_280px] md:flex md:max-w-[560px]">{search}</div>
      ) : null}
      {status ? <div className="min-w-0 md:shrink-0 lg:hidden">{status}</div> : null}
      <div className="ml-auto flex items-center gap-2.5">{actions}</div>
    </header>
  )
}
