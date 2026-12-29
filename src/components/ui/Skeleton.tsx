import { type HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

/**
 * Bloco de esqueleto no formato do conteúdo que vai chegar.
 * Decorativo: marque o contêiner com `aria-busy` e um rótulo como "Carregando tarefas".
 * Com movimento reduzido, o brilho para (regra em tokens.css).
 */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span aria-hidden="true" className={cn('block skeleton rounded-tag', className)} {...props} />
}
