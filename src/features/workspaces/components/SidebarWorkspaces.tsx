import { Link } from 'react-router'

import { IconPlus, IconSettings, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { useActiveWorkspaces, useWorkspaceFilter } from '../hooks'
import { WorkspaceDot } from './WorkspaceDot'

const rowClass =
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-item border-0 bg-transparent px-3 text-left ' +
  'text-ui no-underline focus-visible:shadow-focus hover:bg-hover'

/** Bloco "Espaços" da sidebar: escolher um espaço filtra o app inteiro. */
export function SidebarWorkspaces() {
  const { active, isPending, isError, refetch } = useActiveWorkspaces()
  const { filter, setFilter } = useWorkspaceFilter()

  return (
    <section aria-labelledby="sidebar-espacos" className="flex flex-col gap-0.5">
      <h2 id="sidebar-espacos" className="px-3 pb-1.5 eyebrow">
        Espaços
      </h2>
      {isPending ? (
        <div className="flex flex-col gap-2 px-3 py-1" aria-label="Carregando espaços">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : isError ? (
        <div className="flex flex-col gap-1 px-3 py-1">
          <p className="text-caption text-fg-2">Não deu para carregar os espaços.</p>
          <button
            type="button"
            className="min-h-11 cursor-pointer self-start rounded-item border-0 bg-transparent px-0 text-ui font-medium text-accent focus-visible:shadow-focus"
            onClick={() => void refetch()}
          >
            Tentar de novo
          </button>
        </div>
      ) : (
        active.map((workspace) => {
          const selected = filter === workspace.id
          return (
            <button
              key={workspace.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilter(selected ? 'all' : workspace.id)}
              className={cn(rowClass, selected ? 'bg-fill-active font-medium text-fg-1' : 'text-fg-1')}
            >
              <WorkspaceDot color={workspace.color} glow className="mx-1" />
              <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
            </button>
          )
        })
      )}
      <Link to="/espacos?novo=1" className={cn(rowClass, 'text-fg-2 [&_svg]:text-fg-3')}>
        <IconPlus size={18} />
        Novo espaço
      </Link>
      <Link to="/espacos" className={cn(rowClass, 'text-fg-2 [&_svg]:text-fg-3')}>
        <IconSettings size={18} />
        Gerenciar espaços
      </Link>
    </section>
  )
}
