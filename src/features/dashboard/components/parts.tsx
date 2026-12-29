import { type ReactNode, useId } from 'react'
import { Link } from 'react-router'

import { Art, ErrorState, Pane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'

type Props = {
  title: string
  /** Contexto curto ao lado do título: "1 de 4 hoje". */
  note?: ReactNode
  link?: { to: string; label: string }
  children: ReactNode
  className?: string
}

/** Um bloco do dashboard: título, contexto curto e o atalho para o módulo. */
export function Block({ title, note, link, children, className }: Props) {
  const id = useId()
  return (
    <Pane aria-labelledby={id} className={cn('@container h-full', className)}>
      <header className="flex items-baseline gap-2.5">
        <h2 id={id} className="m-0 font-display text-widget">
          {title}
        </h2>
        {note ? <span className="min-w-0 truncate text-[13px] text-fg-3">{note}</span> : null}
        {link ? (
          <Link
            to={link.to}
            aria-label={`${link.label}: ${title}`}
            className="hit-area ml-auto shrink-0 rounded-item text-[13.5px] font-medium text-link no-underline hover:underline focus-visible:shadow-focus"
          >
            {link.label}
          </Link>
        ) : null}
      </header>
      {children}
    </Pane>
  )
}

/** Bloco com uma figura no canto: o que vem a seguir num módulo, em destaque. */
export function ArtBlock({
  title,
  headline,
  note,
  art,
  children,
}: {
  title: string
  headline: string
  note: string
  art: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <Pane aria-labelledby={id} className="h-full">
      <Art src={art} size={92} className="absolute top-4 right-4" />
      <header className="flex min-h-[74px] flex-col gap-0.5 pr-[100px]">
        <h2 id={id} className="m-0 font-display text-widget">
          {title}
        </h2>
        <p className="m-0 line-clamp-3 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] break-words">
          {headline}
        </p>
        <span className="text-[13px] text-fg-3">{note}</span>
      </header>
      {children}
    </Pane>
  )
}

/** A bolinha com a cor do espaço. O nome vem escrito ao lado. */
export const Dot = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn('size-[7px] shrink-0 rounded-full', className ?? 'bg-fg-3')} />
)

export function RowsSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div aria-label={label} aria-busy="true" className="flex flex-col gap-3 py-1">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11 rounded-card" />
      ))}
    </div>
  )
}

/** Um bloco que não carregou não derruba os outros. */
export const BlockError = ({ what, onRetry }: { what: string; onRetry: () => void }) => (
  <ErrorState
    title={`Não deu para carregar ${what}`}
    description="Confira a conexão e tente de novo. Os outros blocos continuam funcionando."
    onRetry={onRetry}
  />
)
