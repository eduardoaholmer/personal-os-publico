import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'

import {
  AccountMenu,
  MobileTabBar,
  Sidebar,
  SidebarDrawer,
  SyncIndicator,
  Topbar,
  useBottomBarStore,
} from '@/components/layout'
import {
  Button,
  IconLogout,
  IconPlus,
  IconSearch,
  IconSettings,
  IconStar,
  IconTrash,
  Kbd,
  Orb,
  Toaster,
} from '@/components/ui'
import { signOut, useAuth } from '@/features/auth'
import { QuickCapture, useCaptureStore } from '@/features/capture'
import { useProfile, useTimeZone, useTransparencyPreference } from '@/features/profile'
import { useNotificationClicks } from '@/features/reminders'
import { CommandPalette, usePaletteStore } from '@/features/search'
import { agoLabel, SyncBanner, SyncConflicts, useSyncBridge } from '@/features/sync'
import { CalendarTaskRow } from '@/features/calendar'
import { NoteMentions } from '@/features/notes'
import { useCourseOptions } from '@/features/studies'
import { CourseOptions, type Task, TaskDetailsExtras, useFocusCount } from '@/features/tasks'
import { TrashCount } from '@/features/trash'
import { forgetCopy } from '@/features/backup'
import {
  SidebarWorkspaces,
  useActiveWorkspaces,
  useWorkspaceFilter,
  WorkspaceSwitcher,
} from '@/features/workspaces'
import { DemoBanner } from '@/demo/DemoBanner'
import { isDemo } from '@/lib/demo'
import { useNow } from '@/lib/useNow'
import { useSyncStatus } from '@/lib/sync/useSyncStatus'

import { initialsFor } from './initials'
import { navGroups, tabsLeft, tabsRight } from './navigation'
import { useGlobalShortcuts } from './useGlobalShortcuts'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Blocos de outros módulos no painel da tarefa. */
const renderTaskExtras = (task: Task) => (
  <>
    <CalendarTaskRow task={task} />
    <NoteMentions type="task" id={task.id} />
  </>
)

/**
 * Estrutura das telas autenticadas. Desktop (≥ 1024 px): sidebar fixa. Tablet: a mesma sidebar
 * numa gaveta. Celular (< 768 px): barra inferior. Sem a sidebar à vista, o indicador de sync vai
 * para o topo.
 */
export function AppShell() {
  const auth = useAuth()
  const location = useLocation()
  const sync = useSyncStatus()
  useSyncBridge()
  const profile = useProfile()
  useTransparencyPreference()
  useGlobalShortcuts()
  useNotificationClicks()
  // Quem sai da conta não deixa a cópia de segurança na memória.
  useEffect(() => forgetCopy, [])
  const openCapture = useCaptureStore((s) => s.openCapture)
  const openPalette = usePaletteStore((s) => s.openPalette)
  const barTaken = useBottomBarStore((s) => s.taken > 0)
  const timeZone = useTimeZone()
  const now = useNow()
  const courseOptions = useCourseOptions()
  const { active } = useActiveWorkspaces()
  const { matches } = useWorkspaceFilter()
  const activeIds = new Set(active.map((w) => w.id))
  const focusCount = useFocusCount(
    (t) => activeIds.has(t.workspace_id) && matches(t.workspace_id),
    timeZone,
    now,
  )
  // Contador de "atrasadas + hoje" no item Tarefas.
  const groups = navGroups.map((group) => ({
    ...group,
    items: group.items.map((item) =>
      item.to === '/tarefas' ? { ...item, badge: focusCount || undefined } : item,
    ),
  }))
  // A gaveta guarda a página em que foi aberta: trocar de página a fecha sozinha.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null)
  const menuOpen = menuOpenAt === location.pathname

  const email = auth.status === 'signed-in' ? auth.session.user.email : undefined

  const syncIndicator = (
    <SyncIndicator
      status={sync.status}
      pending={sync.pending}
      detail={
        sync.status === 'synced' && sync.lastSyncedAt
          ? `Última alteração enviada ${agoLabel(sync.lastSyncedAt, Math.max(now.getTime(), sync.lastSyncedAt))}`
          : undefined
      }
    />
  )

  return (
    <div className="relative min-h-dvh">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <Orb tone="blue" style={{ top: -280, left: 120, width: 780, height: 780, opacity: 0.6 }} />
        <Orb tone="violet" style={{ top: -220, right: -140, opacity: 0.55 }} />
        <Orb tone="cyan" style={{ bottom: -300, left: -280, width: 700, height: 700, opacity: 0.4 }} />
        <Orb tone="magenta" style={{ bottom: -360, right: -220, opacity: 0.32 }} />
      </div>

      <a
        href="#conteudo"
        className="sr-only z-50 rounded-control px-4 py-3 text-ui font-semibold glass-strong focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <div className="relative mx-auto flex max-w-[1680px] gap-5 px-4 pt-4 md:p-5">
        <Sidebar
          groups={groups}
          switcher={<WorkspaceSwitcher />}
          footer={syncIndicator}
          className="sticky top-5 hidden max-h-[calc(100dvh-40px)] w-[256px] shrink-0 lg:flex"
        >
          <SidebarWorkspaces />
        </Sidebar>

        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <Topbar
            onOpenMenu={() => setMenuOpenAt(location.pathname)}
            status={<SyncIndicator compact status={sync.status} pending={sync.pending} />}
            search={
              <button
                type="button"
                onClick={openPalette}
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-full border border-line bg-fill px-[18px] text-left text-ui text-fg-3 glass hover:text-fg-2 focus-visible:shadow-focus"
              >
                <IconSearch size={18} />
                <span className="min-w-0 flex-1 truncate">Buscar ou executar um comando…</span>
                <Kbd aria-label={isMac ? 'Command K' : 'Control K'}>{isMac ? '⌘K' : 'Ctrl K'}</Kbd>
              </button>
            }
            actions={
              <>
                <Button onClick={openCapture} className="max-md:hidden">
                  <IconPlus size={16} />
                  Capturar
                  <Kbd className="ml-1 border-transparent bg-bg/10 px-1.5 py-0 text-bg!">C</Kbd>
                </Button>
                <AccountMenu
                  initials={initialsFor(profile.data?.display_name, email)}
                  email={email}
                  links={[
                    { to: '/espacos', label: 'Espaços', icon: <IconStar /> },
                    { to: '/lixeira', label: 'Lixeira', icon: <IconTrash />, side: <TrashCount /> },
                    { to: '/preferencias', label: 'Preferências', icon: <IconSettings /> },
                  ]}
                  onSignOut={() => void signOut()}
                  signOutIcon={<IconLogout />}
                />
              </>
            }
          />
          <main
            id="conteudo"
            tabIndex={-1}
            className="flex min-w-0 flex-col gap-5 pb-[calc(100px+env(safe-area-inset-bottom))] outline-none md:pb-6"
          >
            {isDemo ? <DemoBanner /> : null}
            <SyncBanner />
            <CourseOptions value={courseOptions}>
              <TaskDetailsExtras value={renderTaskExtras}>
                <Outlet />
              </TaskDetailsExtras>
            </CourseOptions>
          </main>
        </div>
      </div>

      {barTaken ? null : (
        <MobileTabBar
          left={tabsLeft}
          right={tabsRight}
          className="md:hidden"
          center={
            <button
              type="button"
              aria-label="Captura rápida"
              onClick={openCapture}
              className="shadow-glow grid size-[54px] shrink-0 cursor-pointer place-items-center rounded-[18px] border-0 bg-fg-1 p-0 text-bg focus-visible:shadow-focus"
            >
              <IconPlus size={24} />
            </button>
          }
        />
      )}
      <Toaster />
      <SyncConflicts />
      <QuickCapture />
      <CommandPalette />

      <SidebarDrawer open={menuOpen} onClose={() => setMenuOpenAt(null)}>
        {menuOpen ? (
          <Sidebar
            groups={groups}
            switcher={<WorkspaceSwitcher />}
            footer={syncIndicator}
            className="h-full w-full"
          >
            <SidebarWorkspaces />
          </Sidebar>
        ) : null}
      </SidebarDrawer>
    </div>
  )
}
