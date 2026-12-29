import { type ReactNode, type SVGProps } from 'react'
import { Link } from 'react-router'

import { IconChevronLeft, isCalm } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Space } from '../useNotesData'

/** A bolinha do espaço. O nome dele vai sempre ao lado. */
export const Dot = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn('inline-block size-[7px] shrink-0 rounded-full', className)} />
)

/** O losango de projeto, o mesmo da tela Projetos. */
export const ProjectMark = () => (
  <i aria-hidden="true" className="mx-1 block size-2 shrink-0 rotate-45 rounded-[2px] bg-violet-soft" />
)

const starPath = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z'
const Star = ({ filled, ...props }: SVGProps<SVGSVGElement> & { filled: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d={starPath} />
  </svg>
)

export function StarButton({
  on,
  name,
  onClick,
  size = 17,
  className,
}: {
  on: boolean
  /** No mural há várias: o nome da nota diz qual. */
  name?: string
  onClick: () => void
  size?: number
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={name ? `Favorita: ${name}` : 'Favorita'}
      onClick={onClick}
      className={cn(
        'grid size-11 shrink-0 cursor-pointer place-items-center rounded-[14px] border-0 bg-transparent p-0 focus-visible:shadow-focus',
        on ? 'text-warning-fg' : 'text-fg-3 hover:text-fg-1',
        className,
      )}
    >
      <Star filled={on} width={size} height={size} />
    </button>
  )
}

/** Escolha em pílula, dos cartões de pasta, etiqueta e lugar. */
export function ChoiceChip({
  chosen,
  onClick,
  children,
  autoFocusIn = false,
}: {
  chosen: boolean
  onClick: () => void
  children: ReactNode
  autoFocusIn?: boolean
}) {
  return (
    <button
      type="button"
      data-autofocus={autoFocusIn ? '' : undefined}
      aria-pressed={chosen}
      onClick={onClick}
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-[15px] text-[13.5px] font-medium focus-visible:shadow-focus',
        chosen
          ? 'border-line-strong bg-fill-active text-fg-1'
          : 'border-line bg-fill text-fg-2 hover:text-fg-1',
      )}
    >
      {children}
    </button>
  )
}

export function SpaceChips({
  spaces,
  chosen,
  onChoose,
}: {
  spaces: Space[]
  chosen: string | undefined
  onChoose: (id: string) => void
}) {
  return (
    <div role="group" aria-label="Espaço" className="flex flex-wrap gap-2">
      {spaces.map((space) => (
        <ChoiceChip key={space.id} chosen={space.id === chosen} onClick={() => onChoose(space.id)}>
          <Dot className={space.dotClass} />
          {space.name}
        </ChoiceChip>
      ))}
    </div>
  )
}

/** Botão discreto em azul: "Virar tarefa", "Abrir página". */
export const quietButton =
  'inline-flex min-h-11 cursor-pointer items-center gap-[7px] rounded-[10px] border-0 bg-transparent px-1.5 text-[13.5px] font-medium whitespace-nowrap text-link hover:text-fg-1 focus-visible:shadow-focus'

export const BackToWall = ({ to, onLeave }: { to: string; onLeave?: () => void }) => (
  <Link
    to={to}
    viewTransition={!isCalm()}
    onClick={onLeave}
    className="mr-auto -ml-0.5 inline-flex min-h-11 items-center gap-1 self-start rounded-item pr-2.5 pl-0.5 text-[14px] font-medium text-fg-2 no-underline hover:text-fg-1 focus-visible:shadow-focus"
  >
    <IconChevronLeft size={16} />
    Anotações
  </Link>
)
