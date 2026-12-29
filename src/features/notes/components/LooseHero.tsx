import { Link } from 'react-router'

import { IconTurn, isCalm, Led, Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Note } from '../types'
import { isLoose, type Item, nameOf } from '../wall'
import { quietButton } from './parts'

const SHOWN = 3

type Props = {
  notes: { note: Note; items: Item[]; loose: Item[] }[]
  linkTo: (note: Note) => string
  onTurn: (note: Note, item: Item) => void
}

/** Os itens que só existem dentro de uma nota: não aparecem em Tarefas até alguém trazê-los. */
export function LooseHero({ notes, linkTo, onTurn }: Props) {
  const total = notes.reduce((sum, { loose }) => sum + loose.length, 0)
  if (!total) return null
  return (
    <Pane
      aria-label="Em aberto só nas notas"
      className="grid! grid-cols-[minmax(0,1fr)] items-center gap-2.5! pt-[18px]! pr-0! pb-1.5! pl-[18px]! md:pr-3! md:pb-2.5! md:pl-5! min-[62.5rem]:grid-cols-[minmax(0,236px)_minmax(0,1fr)] min-[62.5rem]:gap-5! min-[62.5rem]:py-4! min-[62.5rem]:pr-4! min-[83.25rem]:grid-cols-[minmax(0,280px)_minmax(0,1fr)] min-[83.25rem]:pl-[26px]!"
    >
      <div className="flex items-center gap-4 pr-[18px] min-[62.5rem]:pr-0 min-[83.25rem]:gap-[22px]">
        <Led text={String(total)} className="h-[50px] md:h-16" />
        <div>
          <p className="m-0 font-display text-[17px] leading-[1.2] font-medium tracking-[-0.02em] text-fg-2 md:text-[18px] min-[83.25rem]:text-[20px]">
            <span className="sr-only">{total} </span>
            {total === 1 ? 'item em aberto' : 'itens em aberto'}{' '}
            <strong className="font-semibold text-fg-1 min-[62.5rem]:block">só nas notas</strong>
          </p>
          <p className="m-0 mt-1 text-[13.5px] text-fg-2 md:mt-1.5">
            {total === 1 ? 'Ele não aparece' : 'Eles não aparecem'} em Tarefas.
          </p>
        </div>
      </div>
      <ul className="relative m-0 -ml-3.5 no-scrollbar grid list-none auto-cols-[min(74%,270px)] grid-flow-col gap-1 overflow-x-auto p-0 pr-3 md:auto-cols-[minmax(0,1fr)] min-[62.5rem]:ml-0 min-[62.5rem]:auto-cols-[minmax(0,1fr)] min-[62.5rem]:pr-0">
        {notes.slice(0, SHOWN).map(({ note, items, loose }) => {
          const [next] = loose
          return next ? (
            <li
              key={note.id}
              className="flex min-w-0 flex-col gap-0.5 border-divider px-3.5 pt-2.5 pb-1.5 not-first:border-l"
            >
              <Parts items={items} />
              <Link
                to={linkTo(note)}
                viewTransition={!isCalm()}
                className="flex min-h-11 max-w-full items-center self-start rounded-lg text-[13px] text-fg-2 no-underline hover:text-fg-1 focus-visible:shadow-focus min-[62.5rem]:min-h-8"
              >
                <span className="truncate">{nameOf(note)}</span>
              </Link>
              <p title={next.text} className="m-0 line-clamp-2 text-[14.5px] leading-[1.35] font-medium">
                {next.text}
              </p>
              <div className="mt-auto flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onTurn(note, next)}
                  className={cn(quietButton, '-ml-1.5')}
                >
                  <IconTurn size={17} />
                  Virar tarefa <span className="sr-only">: {next.text}</span>
                </button>
                {loose.length > 1 ? (
                  <span className="text-[13px] text-fg-3">mais {loose.length - 1}</span>
                ) : null}
              </div>
            </li>
          ) : null
        })}
      </ul>
    </Pane>
  )
}

const MAX_PARTS = 14

/** Um traço por item da nota: cheio é feito, contorno é o que falta. */
const Parts = ({ items }: { items: Item[] }) => (
  <span aria-hidden="true" className="flex gap-[3px] pt-1">
    {items.slice(0, MAX_PARTS).map((item) => (
      <i
        key={item.line}
        className={cn(
          'h-2.5 max-w-[22px] flex-1 rounded-[3px]',
          isLoose(item) ? 'inset-ring-[1.25px] inset-ring-tick-line' : 'bg-agenda-bar',
        )}
      />
    ))}
  </span>
)
