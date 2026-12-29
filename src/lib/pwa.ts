import { useSyncExternalStore } from 'react'

/** O evento que o Chrome/Edge disparam quando o app pode ser instalado. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const emit = () => {
  for (const listener of listeners) listener()
}

function standalone() {
  if (typeof window === 'undefined') return false
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return (
    ios ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
  )
}

if (typeof window !== 'undefined') {
  // O convite só existe quando o navegador oferece (Estados 09): guardamos para usar no botão.
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as InstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    deferred = null
    emit()
  })
}

type InstallState = { canInstall: boolean; installed: boolean }
let snapshot: InstallState = { canInstall: false, installed: false }
function read(): InstallState {
  const next = { canInstall: deferred !== null, installed: installed || standalone() }
  if (next.canInstall !== snapshot.canInstall || next.installed !== snapshot.installed) snapshot = next
  return snapshot
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Abre o convite do navegador. Devolve true se a pessoa aceitou. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred
  if (!event) return false
  deferred = null
  emit()
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome === 'accepted'
}

export function useInstallPrompt(): InstallState {
  return useSyncExternalStore(subscribe, read, () => snapshot)
}
