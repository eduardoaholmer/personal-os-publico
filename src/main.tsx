import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import '@/styles/globals.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { registerSW } from 'virtual:pwa-register'

import { App } from '@/app/App'
import { toast } from '@/components/ui'
import { applyStoredTransparency } from '@/features/profile'

const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root não encontrado em index.html')

applyStoredTransparency()

// Service worker: guarda a estrutura do app para abrir sem internet. Versão nova só entra
// quando a pessoa pedir, para não recarregar no meio de uma edição.
const updateApp = registerSW({
  onNeedRefresh() {
    toast({
      message: 'Nova versão disponível',
      detail: 'Atualize quando quiser',
      action: { label: 'Atualizar', onClick: () => void updateApp(true) },
      duration: 600_000,
    })
  },
  onOfflineReady() {
    toast({ tone: 'success', message: 'Pronto para usar sem internet' })
  },
})

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
