import { type ReactNode } from 'react'

import { Orb, Pane } from '@/components/ui'

/** Tela com uma mensagem só, no meio: página que não existe e erro da rota. */
export function MessageScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Orb tone="blue" style={{ top: -240, left: '-10%', width: 680, height: 680, opacity: 0.45 }} />
      <Orb tone="violet" style={{ top: -160, right: -180, opacity: 0.34 }} />
      <main className="relative grid min-h-dvh place-items-center p-4">
        <Pane className="w-full max-w-md">
          <h1 className="sr-only">{title}</h1>
          {children}
        </Pane>
      </main>
    </div>
  )
}
