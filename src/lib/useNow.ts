import { useEffect, useState } from 'react'

/**
 * Hora atual, atualizada a cada minuto: a lista muda de grupo à meia-noite sem recarregar.
 * O celular para o relógio com o app em segundo plano; ao voltar para a tela, acerta na hora.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const timer = window.setInterval(refresh, intervalMs)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}
