import { BrandMark } from '@/components/ui'

/** Tela curta enquanto a sessão salva é lida. */
export function FullScreenStatus({ label }: { label: string }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div role="status" className="flex flex-col items-center gap-4">
        <BrandMark size={40} />
        <span
          aria-hidden="true"
          className="size-5 animate-spinner rounded-full border-2 border-accent/25 border-t-accent"
        />
        <span className="sr-only">{label}</span>
      </div>
    </main>
  )
}
