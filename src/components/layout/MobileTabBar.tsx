import { type ReactNode } from 'react'
import { NavLink } from 'react-router'

import { cn } from '@/lib/cn'

export type TabEntry = { to: string; label: string; icon: ReactNode; end?: boolean }

export type MobileTabBarProps = {
  /** Dois destinos de cada lado do botão central. */
  left: TabEntry[]
  right: TabEntry[]
  /** Botão central de captura. Sem ele, os destinos se distribuem sozinhos. */
  center?: ReactNode
  className?: string
}

function Tab({ to, label, icon, end }: TabEntry) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-h-[52px] min-w-14 flex-col items-center justify-center gap-1 rounded-item text-[11px] no-underline',
          'focus-visible:shadow-focus',
          isActive ? 'font-semibold text-lume' : 'font-medium text-fg-3',
        )
      }
    >
      {icon}
      {label}
    </NavLink>
  )
}

/** Barra inferior do celular (Início — celular): 4 destinos e o botão de captura no centro. */
export function MobileTabBar({ left, right, center, className }: MobileTabBarProps) {
  return (
    <nav
      aria-label="Navegação"
      className={cn(
        'fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex h-[70px] items-center justify-around rounded-panel px-1.5 glass',
        className,
      )}
    >
      {left.map((tab) => (
        <Tab key={tab.to} {...tab} />
      ))}
      {center}
      {right.map((tab) => (
        <Tab key={tab.to} {...tab} />
      ))}
    </nav>
  )
}
