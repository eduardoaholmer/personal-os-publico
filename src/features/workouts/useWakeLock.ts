import { useEffect } from 'react'

/** Mantém a tela acesa durante o treino, para o aviso do descanso não se perder. */
export function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    // O sistema solta a trava quando o app sai da frente: pede de novo na volta.
    async function hold() {
      if (ended || document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (ended) void lock.release()
      } catch {
        // Bateria fraca ou sem permissão: a tela segue o tempo normal do aparelho.
      }
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [])
}
