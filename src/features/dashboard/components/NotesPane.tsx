import { Link, useNavigate } from 'react-router'

import { Button, EmptyState, IconNote, IconPlus } from '@/components/ui'
import { plainText } from '@/features/notes'
import { cn } from '@/lib/cn'
import { localDateKey, relativeDayLabel } from '@/lib/dates'

import { type DashboardData } from '../useDashboardData'
import { Block, BlockError, Dot, RowsSkeleton } from './parts'

const SHOWN = 4
/** Os cartões na largura toda, sem sobrar buraco na última linha. */
const WIDE: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 @min-[900px]:grid-cols-4',
}

/** As anotações mexidas por último. Na largura toda viram cartões. */
export function NotesPane({ data, wide }: { data: DashboardData; wide: boolean }) {
  const navigate = useNavigate()
  const query = data.queries.notes
  const recent = data.notes.slice(0, SHOWN)
  return (
    <Block title="Notas recentes" link={recent.length ? { to: '/anotacoes', label: 'Ver todas' } : undefined}>
      {query.isPending ? (
        <RowsSkeleton label="Carregando notas" />
      ) : query.isError && !query.data ? (
        <BlockError what="as notas" onRetry={() => void query.refetch()} />
      ) : recent.length === 0 ? (
        <EmptyState
          tone="accent"
          icon={<IconNote size={22} />}
          title="Nenhuma anotação ainda"
          description="Atas, resumos e listas ficam aqui."
          actions={
            <Button variant="glass" onClick={() => void navigate('/anotacoes')}>
              <IconPlus size={16} />
              Ir para Anotações
            </Button>
          }
        />
      ) : (
        <ul
          className={cn(
            'm-0 list-none p-0',
            wide ? cn('grid gap-3', WIDE[recent.length]) : 'flex flex-1 flex-col',
          )}
        >
          {recent.map((note) => {
            const ws = data.wsById.get(note.workspace_id)
            const preview = plainText(note.content).slice(0, 140)
            const when = relativeDayLabel(localDateKey(new Date(note.updated_at), data.timeZone), data.today)
            return (
              <li
                key={note.id}
                className={cn('min-w-0', !wide && 'border-t border-divider first:border-t-0')}
              >
                <Link
                  to={`/anotacoes/${note.id}`}
                  className={cn(
                    'flex h-full flex-col text-[13.5px] leading-[1.45] text-fg-2 no-underline hover:bg-hover focus-visible:shadow-focus',
                    wide
                      ? 'gap-1.5 rounded-[18px] bg-fill px-4 py-[15px] inset-ring inset-ring-line'
                      : 'gap-0.5 rounded-item py-[11px]',
                  )}
                >
                  <span
                    className={cn(
                      'truncate text-[14.5px] font-semibold',
                      note.title ? 'text-fg-1' : 'text-fg-2',
                    )}
                  >
                    {note.title || 'Sem título'}
                  </span>
                  {preview ? (
                    <span className={cn('break-words', wide ? 'line-clamp-2' : 'line-clamp-1')}>
                      {preview}
                    </span>
                  ) : null}
                  <span className="mt-auto flex items-center gap-[7px] pt-1 text-[13px] text-fg-3">
                    <Dot className={ws?.dotClass} />
                    {[ws?.name, when.toLocaleLowerCase('pt-BR')].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Block>
  )
}
