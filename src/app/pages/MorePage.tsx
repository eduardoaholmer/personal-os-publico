import { type ReactNode } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout'
import { Button, IconLogout, IconSettings, IconStar, IconTrash, Pane } from '@/components/ui'
import { signOut, useAuth } from '@/features/auth'

import { navGroups, tabsLeft, tabsRight } from '../shell/navigation'

const inBar = new Set([...tabsLeft, ...tabsRight].map((tab) => tab.to))
/** O que não cabe na barra de baixo, na ordem do menu do computador. */
const sections = [
  ...navGroups.flatMap((group) => group.items).filter((item) => !inBar.has(item.to)),
  { to: '/espacos', label: 'Espaços', icon: <IconStar /> },
  { to: '/lixeira', label: 'Lixeira', icon: <IconTrash /> },
  { to: '/preferencias', label: 'Preferências', icon: <IconSettings /> },
]

function Tile({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <li className="flex">
      <Link
        to={to}
        className="pane flex min-h-[104px] w-full flex-col items-center justify-center gap-3 px-1 py-4 text-center text-[13px] font-medium text-fg-1 no-underline transition-[filter] duration-(--dur-hover) ease-glass hover:brightness-125 focus-visible:shadow-focus active:brightness-90 max-[23.375rem]:text-[12px]"
      >
        <span
          aria-hidden="true"
          className="grid size-11 place-items-center rounded-full bg-fill-strong text-link [&>svg]:size-[21px]"
        >
          {icon}
        </span>
        {label}
      </Link>
    </li>
  )
}

/** "Mais" do celular: tudo que não está na barra de baixo, numa tela só, e a conta. */
export function MorePage() {
  const auth = useAuth()
  const email = auth.status === 'signed-in' ? auth.session.user.email : undefined
  return (
    <>
      <PageHeader title="Mais" />
      <nav aria-label="Outras seções">
        <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0 md:gap-4 lg:grid-cols-5">
          {sections.map((section) => (
            <Tile key={section.to} to={section.to} icon={section.icon} label={section.label} />
          ))}
        </ul>
      </nav>
      <Pane aria-label="Conta" className="flex-row! items-center justify-between py-3! pl-5!">
        <p className="m-0 min-w-0 truncate text-caption text-fg-2">{email}</p>
        <Button variant="text" size="sm" onClick={() => void signOut()}>
          <IconLogout />
          Sair
        </Button>
      </Pane>
    </>
  )
}
