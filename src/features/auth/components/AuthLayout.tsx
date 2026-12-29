import { type ReactNode } from 'react'
import { Link } from 'react-router'

import { BrandMark, Orb, Pane } from '@/components/ui'

/** Moldura das telas de entrada: luz ambiente, marca e um cartão de vidro centralizado. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Orb tone="blue" style={{ top: -240, left: '-10%', width: 680, height: 680, opacity: 0.55 }} />
      <Orb tone="violet" style={{ top: -160, right: -180, opacity: 0.42 }} />
      <Orb tone="cyan" style={{ bottom: -260, left: '30%', width: 620, height: 620, opacity: 0.28 }} />

      <main className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col justify-center gap-6 px-4 py-10">
        <div className="flex items-center gap-2.5 self-center">
          <BrandMark size={32} />
          <span className="font-display text-[17px] font-semibold tracking-[-0.01em]">Personal OS</span>
        </div>
        <Pane className="gap-0 p-6! md:p-8!">{children}</Pane>
        <Link
          to="/privacidade"
          className="inline-flex min-h-11 items-center self-center rounded-control px-3 text-caption text-fg-2 underline underline-offset-4"
        >
          Política de privacidade
        </Link>
      </main>
    </div>
  )
}
