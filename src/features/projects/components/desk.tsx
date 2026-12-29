import { type ReactNode } from 'react'

import { cn } from '@/lib/cn'

/** A mesa da aba Código: a frase em cima, a fita e a placa. No celular a placa vem antes da fita. */
export const Table = ({ plain = false, children }: { plain?: boolean; children: ReactNode }) => (
  <div
    className={cn(
      'relative flex flex-col border-t border-divider px-[18px] pt-5 pb-[18px] md:px-7 md:pt-[26px] md:pb-5',
      !plain &&
        'md:grid md:grid-cols-[minmax(0,1fr)_250px] md:gap-x-[26px] min-[73.75rem]:grid-cols-[minmax(0,1fr)_296px] min-[73.75rem]:gap-x-[34px]',
    )}
  >
    {children}
  </div>
)

/** O que está acontecendo, em uma frase, e o que dá para fazer. */
export const DeskHead = ({
  title,
  note,
  children,
}: {
  title: string
  note: ReactNode
  children?: ReactNode
}) => (
  <div className="col-span-full flex items-start gap-5 max-md:contents md:mb-[22px]">
    <div className="min-w-0 max-md:mb-[18px]">
      <h3
        aria-live="polite"
        className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance md:text-[26px]"
      >
        {title}
      </h3>
      <p className="m-0 mt-1.5 max-w-[64ch] text-[15px] text-fg-2">{note}</p>
    </div>
    {children ? <div className="shrink-0 max-md:order-3 max-md:mt-[18px] md:ml-auto">{children}</div> : null}
  </div>
)
