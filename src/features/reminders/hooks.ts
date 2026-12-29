import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'

import { disablePush, enablePush, sendTestPush, usePushStore } from './push'

/** Avisos deste aparelho, com ligar, desligar e testar. */
export function useDevicePush() {
  const state = usePushStore((s) => s.state)
  const refresh = usePushStore((s) => s.refresh)
  const set = usePushStore((s) => s.set)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void refresh()
    // Voltando das configurações do aparelho, a permissão pode ter mudado.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true)
    try {
      await action()
    } catch {
      toast({ message: failure, detail: 'Confira a conexão e tente de novo.' })
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return {
    state,
    busy,
    enable: () =>
      run(async () => {
        const next = await enablePush()
        set(next)
        if (next === 'on') toast({ tone: 'success', message: 'Avisos ligados neste aparelho' })
      }, 'Não deu para ligar os avisos'),
    disable: () =>
      run(async () => {
        await disablePush()
        await refresh()
      }, 'Não deu para desligar os avisos'),
    test: () =>
      run(async () => {
        const sent = await sendTestPush()
        toast(
          sent > 0
            ? { tone: 'success', message: 'Aviso de teste enviado' }
            : { message: 'Nenhum aparelho recebeu', detail: 'Desligue e ligue os avisos de novo.' },
        )
      }, 'Não deu para enviar o teste'),
  }
}

/** Tocar na notificação com o app aberto: o service worker manda o endereço (public/push-sw.js). */
export function useNotificationClicks() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const { serviceWorker } = navigator
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null
      if (data?.type !== 'abrir' || !data.url?.startsWith('/') || data.url.startsWith('//')) return
      // O item pode ter sido criado em outro aparelho, com este app aberto e parado.
      void queryClient.invalidateQueries()
      void navigate(data.url)
    }
    serviceWorker.addEventListener('message', onMessage)
    return () => serviceWorker.removeEventListener('message', onMessage)
  }, [navigate, queryClient])
}
