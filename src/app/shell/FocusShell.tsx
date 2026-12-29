import { Outlet } from 'react-router'

import { SyncIndicator } from '@/components/layout'
import { Orb, Toaster } from '@/components/ui'
import { useTransparencyPreference } from '@/features/profile'
import { useNotificationClicks } from '@/features/reminders'
import { SyncConflicts, useSyncBridge } from '@/features/sync'
import { useSyncStatus } from '@/lib/sync/useSyncStatus'

/**
 * Telas de uma tarefa só (treino em andamento): sem menu nem barra inferior. A
 * sincronização continua ligada e o indicador fica no topo. A largura é de cada tela.
 */
export function FocusShell() {
  const sync = useSyncStatus()
  useSyncBridge()
  useTransparencyPreference()
  useNotificationClicks()
  return (
    <div className="relative min-h-dvh">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <Orb tone="cyan" style={{ top: 60, left: -200, width: 460, height: 460 }} />
        <Orb tone="blue" style={{ top: 180, right: -200, width: 440, height: 440 }} />
        <Orb tone="violet" style={{ bottom: -200, left: 40, width: 420, height: 420 }} />
      </div>
      <main className="relative flex min-h-dvh w-full flex-col">
        <div className="flex justify-center px-5 pt-[calc(12px+env(safe-area-inset-top))]">
          <SyncIndicator compact status={sync.status} pending={sync.pending} />
        </div>
        <Outlet />
      </main>
      <Toaster />
      <SyncConflicts />
    </div>
  )
}
