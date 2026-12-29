import { useId, useState } from 'react'

import {
  Button,
  IconCloudOff,
  IconNote,
  IconProjects,
  IconTasks,
  IconWarning,
  StatusPill,
} from '@/components/ui'
import { useOnline } from '@/lib/sync/useOnline'
import { useOutbox } from '@/lib/sync/useSyncStatus'

import { useConflictChoices } from '../conflicts'
import { itemMeta } from '../labels'
import { useConflictUi } from '../store'

const ICONS: Record<string, typeof IconTasks> = {
  tasks: IconTasks,
  notes: IconNote,
  note_folders: IconNote,
  sync_note_links: IconNote,
  projects: IconProjects,
  milestones: IconProjects,
}

/**
 * Faixa de sincronização (Estados 04): sem internet, avisa e mostra a fila do aparelho;
 * com conflito pendente, oferece revisar. Some quando está tudo certo.
 */
export function SyncBanner() {
  const online = useOnline()
  const { items } = useOutbox()
  const conflicts = useConflictChoices()
  const review = useConflictUi((s) => s.review)
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (online && conflicts.length === 0) return null

  return (
    <section aria-label="Sincronização" className="flex flex-col gap-2">
      {online ? null : (
        <div className="rounded-widget border border-warning/30 bg-warning/8">
          <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
            <IconCloudOff size={18} className="shrink-0 text-warning-fg" />
            <p className="m-0 flex-1 text-ui">
              <strong className="font-semibold text-warning-fg">Você está offline.</strong>{' '}
              <span className="text-fg-2 max-sm:hidden">Consulta e captura seguem funcionando.</span>
            </p>
            {items.length ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((v) => !v)}
                className="min-h-11 cursor-pointer rounded-control border-0 bg-transparent px-2 text-caption font-semibold text-fg-1 tabular hover:bg-hover focus-visible:shadow-focus"
              >
                {items.length} na fila {open ? '▴' : '▾'}
              </button>
            ) : (
              <span className="text-caption text-fg-3">Nada na fila</span>
            )}
          </div>
          {open && items.length ? (
            <ul id={listId} className="m-0 list-none border-t border-warning/20 p-0">
              {items.map((item) => {
                const Icon = ICONS[item.table] ?? IconTasks
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 border-b border-divider px-4 py-2.5 last:border-0"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line bg-field text-fg-2">
                      <Icon size={15} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-ui font-medium">{item.label || itemMeta(item)}</span>
                      <span className="text-caption text-fg-3">{itemMeta(item)}</span>
                    </span>
                    {item.status === 'conflict' ? (
                      <StatusPill tone="danger" symbol="!">
                        Escolher
                      </StatusPill>
                    ) : (
                      <StatusPill tone="warning">Na fila</StatusPill>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
      )}
      {conflicts.length ? (
        <div className="flex min-h-12 flex-wrap items-center gap-3 rounded-widget border border-danger/30 bg-danger/8 px-4 py-2">
          <IconWarning size={18} className="shrink-0 text-danger-fg" />
          <p className="m-0 flex-1 text-ui">
            {conflicts.length === 1
              ? 'Um item mudou em dois lugares e precisa da sua escolha.'
              : `${conflicts.length} itens mudaram em dois lugares e precisam da sua escolha.`}
          </p>
          <Button size="sm" variant="outline" onClick={review}>
            Revisar
          </Button>
        </div>
      ) : null}
    </section>
  )
}
