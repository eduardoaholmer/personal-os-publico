import { cn } from '@/lib/cn'

import { useActiveWorkspaces, useWorkspaceFilter } from '../hooks'
import { WorkspaceDot } from './WorkspaceDot'

const base =
  'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[14px] border px-3.5 text-[13px] font-medium ' +
  'whitespace-nowrap focus-visible:shadow-focus md:rounded-[13px]'
const on = 'border-line-strong bg-fill-active font-semibold text-fg-1'
const off = 'border-transparent text-fg-2 hover:text-fg-1 max-md:glass'

/**
 * Filtro global por espaço. No celular vira uma fileira de chips que rola de lado;
 * a partir de 768 px, um grupo de botões em vidro (Dashboard — desktop).
 */
export function WorkspaceFilter({ className }: { className?: string }) {
  const { active, isPending, isError } = useActiveWorkspaces()
  const { filter, setFilter } = useWorkspaceFilter()

  // Sem espaços para escolher, o filtro não aparece.
  if (isPending || isError || active.length === 0) return null

  return (
    <div
      role="group"
      aria-label="Filtrar por espaço"
      className={cn(
        '-mx-4 no-scrollbar flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-0.5 md:overflow-visible md:rounded-[16px] md:px-[3px] md:py-[3px] md:glass',
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={filter === 'all'}
        className={cn(base, filter === 'all' ? on : off)}
        onClick={() => setFilter('all')}
      >
        Todos
      </button>
      {active.map((workspace) => (
        <button
          key={workspace.id}
          type="button"
          aria-pressed={filter === workspace.id}
          className={cn(base, filter === workspace.id ? on : off)}
          onClick={() => setFilter(workspace.id)}
        >
          <WorkspaceDot color={workspace.color} size="sm" />
          {workspace.name}
        </button>
      ))}
    </div>
  )
}
