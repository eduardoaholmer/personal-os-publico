import { IconCloudOff } from '@/components/ui/icons'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/cn'

export type SyncStatus = 'synced' | 'syncing' | 'offline'

export type SyncIndicatorProps = {
  status: SyncStatus
  /** Itens na fila (sincronizando ou pendentes). */
  pending?: number
  /** Linha de apoio, como "há 2 min". */
  detail?: string
  /** Progresso do envio, de 0 a 100 (só em `syncing`). */
  progress?: number
  /** Versão de uma linha, para o topo do celular e do tablet. */
  compact?: boolean
  className?: string
}

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many
}

/** Indicador de sincronização (Estados 07). Só apresenta: o estado vem de `useSyncStatus`. */
export function SyncIndicator({
  status,
  pending = 0,
  detail,
  progress,
  compact,
  className,
}: SyncIndicatorProps) {
  if (compact) return <CompactSyncIndicator status={status} pending={pending} className={className} />

  const box = 'flex items-center gap-3 rounded-control border px-3.5 py-2.5'

  if (status === 'syncing') {
    return (
      <div role="status" className={cn(box, 'border-accent/30 bg-accent/8', className)}>
        <span
          aria-hidden="true"
          className="size-3.5 shrink-0 animate-spinner rounded-full border-2 border-accent/25 border-t-accent"
        />
        <span className="flex flex-1 flex-col gap-1.5">
          <span className="text-[13px] font-medium">
            Sincronizando {pending} {plural(pending, 'item', 'itens')}…
          </span>
          {progress !== undefined ? (
            <ProgressBar value={progress} label="Progresso da sincronização" size="sm" />
          ) : null}
        </span>
      </div>
    )
  }

  if (status === 'offline') {
    return (
      <div role="status" className={cn(box, 'border-warning/30 bg-warning/8', className)}>
        <IconCloudOff size={16} className="shrink-0 text-warning-fg" />
        <span className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium">
            Offline · {pending} {plural(pending, 'pendente', 'pendentes')}
          </span>
          <span className="text-[11.5px] text-fg-3">{detail ?? 'Sincroniza quando a conexão voltar'}</span>
        </span>
      </div>
    )
  }

  return (
    <div role="status" className={cn(box, 'border-divider bg-field', className)}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success shadow-success" />
      <span className="flex flex-col gap-0.5">
        <span className="text-[13px] font-medium">Tudo sincronizado</span>
        {detail ? <span className="text-[11.5px] text-fg-3">{detail}</span> : null}
      </span>
    </div>
  )
}

const compactText: Record<SyncStatus, (pending: number) => string> = {
  synced: () => 'Tudo sincronizado',
  syncing: (n) => `Sincronizando ${n} ${plural(n, 'item', 'itens')}…`,
  offline: (n) => `Offline · ${n} ${plural(n, 'pendente', 'pendentes')}`,
}

function CompactSyncIndicator({
  status,
  pending,
  className,
}: {
  status: SyncStatus
  pending: number
  className?: string
}) {
  return (
    <div role="status" className={cn('flex min-h-11 items-center gap-2 text-[12.5px] text-fg-2', className)}>
      {status === 'syncing' ? (
        <span
          aria-hidden="true"
          className="size-3 shrink-0 animate-spinner rounded-full border-2 border-accent/25 border-t-accent"
        />
      ) : status === 'offline' ? (
        <IconCloudOff size={15} className="shrink-0 text-warning-fg" />
      ) : (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success shadow-success" />
      )}
      <span className="truncate">{compactText[status](pending)}</span>
    </div>
  )
}
