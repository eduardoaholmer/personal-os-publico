import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { sharedText, useCaptureStore } from '@/features/capture'

/**
 * Destino do "Compartilhar" do celular (share_target em vite.config.ts): abre a captura com o que veio
 * de outro app. Nada é salvo sem a pessoa confirmar, e o endereço some do histórico.
 */
export function SharePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const receive = useCaptureStore((s) => s.receive)
  useEffect(() => {
    receive(sharedText(params))
    void navigate('/', { replace: true })
  }, [params, navigate, receive])
  return null
}
