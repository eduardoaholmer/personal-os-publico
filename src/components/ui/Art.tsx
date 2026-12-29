import { cn } from '@/lib/cn'

/** Ilustração de um bloco. Só enfeite: o leitor de tela pula. */
export const Art = ({ src, size, className }: { src: string; size: number; className?: string }) => (
  <img
    src={src}
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    className={cn('pointer-events-none shrink-0 drop-shadow-[0_14px_18px_rgba(0,0,0,0.45)]', className)}
  />
)
