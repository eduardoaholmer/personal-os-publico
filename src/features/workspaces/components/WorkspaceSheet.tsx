import { useState } from 'react'

import { Button, Sheet, SheetTitle } from '@/components/ui'

import { useWorkspaceMutations } from '../hooks'
import { type Workspace, type WorkspaceColor, type WorkspaceIcon } from '../types'
import { type WorkspaceDraft, WorkspaceForm } from './WorkspaceForm'

/** Painel de um espaço: criar, ou mudar nome, cor e ícone, arquivar e excluir. */
export function WorkspaceSheet({
  workspace,
  onSave,
  onClose,
}: {
  /** Sem espaço, o painel cria um. */
  workspace?: Workspace
  onSave?: (draft: WorkspaceDraft) => void
  onClose: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const { update, remove } = useWorkspaceMutations()
  const title = workspace ? 'Editar espaço' : 'Novo espaço'
  const archived = Boolean(workspace?.archived_at)

  return (
    <Sheet open onClose={onClose} label={title}>
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto p-5 glass-strong md:rounded-widget">
        <SheetTitle onClose={onClose}>{title}</SheetTitle>
        {workspace && confirming ? (
          <div role="alertdialog" aria-labelledby="excluir-espaco" className="flex flex-col gap-4">
            <p id="excluir-espaco" className="m-0 text-[15px] text-fg-1">
              Excluir “{workspace.name}”? Ele some de todas as telas e do filtro.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="danger"
                onClick={() => {
                  remove.mutate(workspace.id)
                  onClose()
                }}
              >
                Excluir espaço
              </Button>
              <Button variant="text" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <WorkspaceForm
            initial={{
              name: workspace?.name ?? '',
              color: (workspace?.color ?? 'blue') as WorkspaceColor,
              icon: (workspace?.icon ?? 'star') as WorkspaceIcon,
            }}
            submitLabel={workspace ? 'Salvar' : 'Criar espaço'}
            onSubmit={(draft) => {
              if (workspace) update.mutate({ id: workspace.id, patch: draft })
              else onSave?.(draft)
              onClose()
            }}
            extra={
              workspace ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      update.mutate({
                        id: workspace.id,
                        patch: { archived_at: archived ? null : new Date().toISOString() },
                      })
                      onClose()
                    }}
                  >
                    {archived ? 'Reativar' : 'Arquivar'}
                  </Button>
                  <Button variant="text" onClick={() => setConfirming(true)}>
                    Excluir
                  </Button>
                </>
              ) : null
            }
          />
        )}
      </div>
    </Sheet>
  )
}
