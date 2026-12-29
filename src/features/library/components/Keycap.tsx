import { type CSSProperties } from 'react'

import { cn } from '@/lib/cn'

import { monogram } from '../links'

/** A tecla de um atalho, com as iniciais e a cor do espaço. Nenhum ícone é buscado no site. */
export const Keycap = ({
  title,
  css,
  size = 'size-[68px] text-[23px]',
}: {
  title: string
  css: string | undefined
  size?: string
}) => (
  <span
    aria-hidden="true"
    style={{ '--c': css } as CSSProperties}
    className={cn(
      'grid place-items-center keycap pb-1 font-display font-bold tracking-[-0.03em] text-fg-1 select-none',
      'transition-[transform,box-shadow] duration-(--dur-hover) ease-glass group-hover:keycap-lit group-active:keycap-down',
      size,
    )}
  >
    {monogram(title)}
  </span>
)
