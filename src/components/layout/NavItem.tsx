import { type ReactNode } from 'react'
import { NavLink, type NavLinkProps } from 'react-router'

import { cn } from '@/lib/cn'

export type NavItemProps = Omit<NavLinkProps, 'className' | 'children'> & {
  icon: ReactNode
  children: ReactNode
  /** Contador à direita, como o número de tarefas de hoje. */
  badge?: number
  className?: string
}

/**
 * Item de navegação da sidebar. O NavLink marca `aria-current="page"` no item ativo,
 * que ganha o realce `nav-now`: amarelo é o agora.
 */
export function NavItem({ icon, children, badge, className, ...props }: NavItemProps) {
  return (
    <NavLink
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-item px-3 text-ui no-underline',
          'transition-[background-color,color] duration-(--dur-hover) ease-glass focus-visible:shadow-focus',
          // Classes do ativo e do inativo nunca se misturam: duas cores no mesmo elemento
          // dependeriam da ordem do CSS gerado.
          isActive
            ? 'font-semibold nav-now [&_svg]:text-lume'
            : 'font-medium text-fg-2 hover:bg-hover hover:text-fg-1 [&_svg]:text-fg-3',
          className,
        )
      }
      {...props}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {badge ? (
        <span className="min-w-[22px] rounded-full bg-fill-active px-[7px] py-0.5 text-center text-[11px] font-semibold text-fg-1 tabular">
          {badge}
        </span>
      ) : null}
    </NavLink>
  )
}
