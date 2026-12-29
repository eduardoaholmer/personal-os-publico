import { create } from 'zustand'

import { getSupabase } from '@/lib/supabase'

/**
 * Avisos neste aparelho:
 * - unsupported: o navegador não tem Web Push
 * - install: iPhone ou iPad fora do app instalado
 * - blocked: a permissão foi negada; só as configurações do aparelho desfazem
 * - off / on: dá para ligar / ligado
 */
export type PushState = 'checking' | 'unsupported' | 'install' | 'blocked' | 'off' | 'on'

/** O service worker demora a ficar pronto só na primeira visita. */
const READY_TIMEOUT = 10_000

function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
}

function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function save(subscription: PushSubscription): Promise<void> {
  const { keys } = subscription.toJSON()
  const { error } = await getSupabase().rpc('push_subscribe', {
    p_endpoint: subscription.endpoint,
    p_p256dh: keys?.p256dh ?? '',
    p_auth: keys?.auth ?? '',
  })
  if (error) throw error
}

export async function readPushState(): Promise<PushState> {
  if (!isSupported()) return isIos() && !isInstalled() ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && (await currentSubscription()) ? 'on' : 'off'
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

async function call<T>(action: 'key' | 'test'): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>('reminders', { body: { action } })
  if (error) throw error
  return data as T
}

async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('service worker não ficou pronto')), READY_TIMEOUT)
  })
  try {
    return await Promise.race([navigator.serviceWorker.ready, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Pede a permissão e registra este aparelho. Chame direto do toque: o Safari exige. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const { publicKey } = await call<{ publicKey: string }>('key')
  const registration = await readyRegistration()
  // Uma inscrição antiga pode ser de outro par de chaves: começa de novo.
  await (await registration.pushManager.getSubscription())?.unsubscribe()
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromBase64Url(publicKey),
  })
  try {
    await save(subscription)
  } catch (error) {
    await subscription.unsubscribe()
    throw error
  }
  return 'on'
}

/** Desliga este aparelho. Sem internet, o servidor esquece o endereço no próximo envio. */
export async function disablePush(): Promise<void> {
  if (!isSupported()) return
  const subscription = await currentSubscription()
  if (!subscription) return
  await subscription.unsubscribe()
  await getSupabase().from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
}

export async function sendTestPush(): Promise<number> {
  return (await call<{ sent: number }>('test')).sent
}

type PushStore = {
  state: PushState
  refresh: () => Promise<void>
  set: (state: PushState) => void
}

/** Estado do aparelho, não da conta: fica fora do cache de dados, que é guardado e restaurado. */
export const usePushStore = create<PushStore>()((set) => ({
  state: 'checking',
  refresh: async () => {
    try {
      set({ state: await readPushState() })
    } catch {
      set({ state: 'unsupported' })
    }
  },
  set: (state) => set({ state }),
}))
