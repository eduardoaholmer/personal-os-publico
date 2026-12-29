import { type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router'

import { PageHeader } from '@/components/layout'
import { Button, ErrorState, IconArrowDown, IconArrowUp, IconPlus, Pane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { colorOf } from '../appearance'
import { nextPosition, useWorkspaceMutations, useWorkspaces } from '../hooks'
import { type Workspace, type WorkspaceContents } from '../types'
import { WorkspaceIconView } from './WorkspaceIconView'
import { WorkspaceSheet } from './WorkspaceSheet'

/** Tela "Espaços": o que cada um tem dentro, a ordem e um toque para mudar. */
export function WorkspacesPage({ contents }: { contents?: Record<string, WorkspaceContents> }) {
  const query = useWorkspaces()
  const [params, setParams] = useSearchParams()
  const [openId, setOpenId] = useState<string | null>(null)
  const { create } = useWorkspaceMutations()

  const list = query.data ?? []
  const active = list.filter((w) => !w.archived_at)
  const archived = list.filter((w) => w.archived_at)
  const open = list.find((w) => w.id === openId)
  const closeCreate = () => setParams({}, { replace: true })

  return (
    <>
      <PageHeader
        title="Espaços"
        description="Cada tarefa, projeto e nota pertence a um espaço. A cor escolhida aqui aparece em todas as telas."
        actions={
          <Button onClick={() => setParams({ novo: '1' }, { replace: true })}>
            <IconPlus size={16} />
            Novo espaço
          </Button>
        }
      />

      {query.isPending ? (
        <Pane aria-label="Carregando espaços">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex min-h-16 items-center gap-3.5">
              <Skeleton className="size-11 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </Pane>
      ) : query.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para carregar seus espaços"
            description="Confira a conexão e tente de novo."
            onRetry={() => void query.refetch()}
          />
        </Pane>
      ) : (
        <>
          <WorkspaceList title="Em uso" items={active} contents={contents} onOpen={setOpenId} reorderable />
          {archived.length > 0 ? (
            <WorkspaceList title="Arquivados" items={archived} contents={contents} onOpen={setOpenId} />
          ) : null}
        </>
      )}

      {params.has('novo') ? (
        <WorkspaceSheet
          onClose={closeCreate}
          onSave={(draft) =>
            create.mutate({ id: crypto.randomUUID(), ...draft, position: nextPosition(list) })
          }
        />
      ) : null}
      {open ? <WorkspaceSheet key={open.id} workspace={open} onClose={() => setOpenId(null)} /> : null}
    </>
  )
}

function WorkspaceList({
  title,
  items,
  contents,
  onOpen,
  reorderable = false,
}: {
  title: string
  items: Workspace[]
  contents?: Record<string, WorkspaceContents>
  onOpen: (id: string) => void
  reorderable?: boolean
}) {
  const headingId = `espacos-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <Pane aria-labelledby={headingId} className="gap-2!">
      <h2 id={headingId} className="m-0 font-display text-widget">
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="m-0 text-[14px] text-fg-2">
          Nenhum espaço em uso. Crie um novo ou reative um arquivado.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((workspace, index) => (
            <WorkspaceRow
              key={workspace.id}
              workspace={workspace}
              contents={contents ? (contents[workspace.id] ?? NOTHING) : undefined}
              previous={reorderable ? items[index - 1] : undefined}
              next={reorderable ? items[index + 1] : undefined}
              arrows={reorderable && items.length > 1}
              onOpen={() => onOpen(workspace.id)}
            />
          ))}
        </ul>
      )}
    </Pane>
  )
}

const NOTHING: WorkspaceContents = { tasks: 0, projects: 0, notes: 0 }
const KINDS = [
  ['tasks', 'tarefa', 'tarefas'],
  ['projects', 'projeto', 'projetos'],
  ['notes', 'nota', 'notas'],
] as const

/** "3 tarefas, 2 projetos e 8 notas", sem o que é zero. */
function contentsText(contents: WorkspaceContents): string {
  const parts = KINDS.filter(([key]) => contents[key]).map(
    ([key, one, many]) => `${contents[key]} ${contents[key] === 1 ? one : many}`,
  )
  if (!parts.length) return 'Vazio'
  return parts.length === 1 ? (parts[0] as string) : `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`
}

function WorkspaceRow({
  workspace,
  contents,
  previous,
  next,
  arrows,
  onOpen,
}: {
  workspace: Workspace
  contents?: WorkspaceContents
  previous?: Workspace
  next?: Workspace
  arrows: boolean
  onOpen: () => void
}) {
  const { update } = useWorkspaceMutations()
  const color = colorOf(workspace.color)
  const insideId = `dentro-${workspace.id}`

  // Trocar de lugar com o vizinho: as duas posições se invertem.
  function swapWith(other: Workspace) {
    update.mutate({ id: workspace.id, patch: { position: other.position } })
    update.mutate({ id: other.id, patch: { position: workspace.position } })
  }

  return (
    <li className="flex items-center gap-1 border-t border-divider py-1.5 first:border-t-0">
      {/* O botão tem só o nome e cobre a linha inteira; o que há dentro é a descrição dele. */}
      <div className="relative -ml-2 flex min-h-16 min-w-0 flex-1 items-center gap-3.5 rounded-card px-2 hover:bg-hover">
        <span
          aria-hidden="true"
          className={cn('grid size-11 shrink-0 place-items-center rounded-full', color.tint, color.text)}
        >
          <WorkspaceIconView icon={workspace.icon} size={19} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <button
            type="button"
            aria-describedby={contents ? insideId : undefined}
            onClick={onOpen}
            className="line-clamp-2 cursor-pointer border-0 bg-transparent p-0 text-left text-[15px] leading-snug font-medium wrap-break-word text-fg-1 after:absolute after:inset-0 after:rounded-card focus-visible:shadow-none! focus-visible:after:shadow-focus"
          >
            <span className="sr-only">Editar</span> {workspace.name}
          </button>
          {contents ? (
            <span id={insideId} className="text-caption text-fg-3 tabular md:sr-only">
              {contentsText(contents)}
            </span>
          ) : null}
        </span>
        {contents ? (
          <span aria-hidden="true" className="hidden md:flex">
            {KINDS.map(([key, one, many]) => (
              <span key={key} className="flex w-24 flex-col items-end lg:w-32">
                <span
                  className={cn(
                    'font-display text-[20px] leading-tight font-semibold tabular',
                    contents[key] ? 'text-fg-1' : 'text-fg-3',
                  )}
                >
                  {contents[key]}
                </span>
                <span className="text-caption text-fg-3">{contents[key] === 1 ? one : many}</span>
              </span>
            ))}
          </span>
        ) : null}
      </div>
      {arrows ? (
        <span className="flex shrink-0 md:ml-4">
          <Arrow label={`Mover ${workspace.name} para cima`} onMove={previous && (() => swapWith(previous))}>
            <IconArrowUp size={16} />
          </Arrow>
          <Arrow label={`Mover ${workspace.name} para baixo`} onMove={next && (() => swapWith(next))}>
            <IconArrowDown size={16} />
          </Arrow>
        </span>
      ) : null}
    </li>
  )
}

/** Sem vizinho, fica o vão, para as setas não dançarem de uma linha para a outra. */
function Arrow({ label, onMove, children }: { label: string; onMove?: () => void; children: ReactNode }) {
  if (!onMove) return <span className="size-11" />
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onMove}
      className="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
    >
      {children}
    </button>
  )
}
