import { type ReactNode } from 'react'

import { BrandMark } from '@/components/ui'
import { cn } from '@/lib/cn'

import { NavItem } from './NavItem'

export type NavEntry = {
  to: string
  label: string
  icon: ReactNode
  /** Contador opcional ao lado do rótulo (ex.: tarefas de hoje). */
  badge?: number
  /** Ativo só no caminho exato (para a raiz). */
  end?: boolean
}

export type NavGroup = { label: string; items: NavEntry[] }

export type SidebarProps = {
  groups: NavGroup[]
  /** Seletor de espaço, logo abaixo da marca. */
  switcher?: ReactNode
  /** Lista de espaços e outros blocos entre a navegação e o rodapé. */
  children?: ReactNode
  /** Preso ao fim: indicador de sincronização. */
  footer?: ReactNode
  className?: string
}

/** Sidebar do desktop (Dashboard — desktop): marca, espaço, grupos de navegação e sincronização. */
export function Sidebar({ groups, switcher, children, footer, className }: SidebarProps) {
  return (
    <aside
      aria-label="Navegação principal"
      className={cn('flex flex-col gap-[22px] overflow-y-auto rounded-panel px-3 py-[18px] glass', className)}
    >
      <div className="flex items-center gap-3 px-2 py-0.5">
        <BrandMark size={34} />
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-[15px] font-bold tracking-[-0.01em]">Personal OS</span>
          <span className="text-[11.5px] text-fg-3">Sistema pessoal</span>
        </div>
      </div>

      {switcher}

      <nav aria-label="Seções" className="flex flex-col gap-[18px]">
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <span className="px-3 pb-1.5 eyebrow">{group.label}</span>
            {group.items.map((item) => (
              <NavItem key={item.to} to={item.to} end={item.end} icon={item.icon} badge={item.badge}>
                {item.label}
              </NavItem>
            ))}
          </div>
        ))}
      </nav>

      {children}

      {footer ? <div className="mt-auto">{footer}</div> : null}
    </aside>
  )
}
