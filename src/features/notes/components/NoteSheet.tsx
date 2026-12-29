import { type CSSProperties } from 'react'
import { Link, useViewTransitionState } from 'react-router'

import { isCalm } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Block } from '../blocks'
import { type Note } from '../types'
import { type NotesData } from '../useNotesData'
import { editedText, nameOf, previewOf, splitHit, stateOf } from '../wall'
import { Dot, StarButton } from './parts'

type Props = {
  note: Note
  data: NotesData
  to: string
  query: string
  /** A mexida por último, com o dobro da largura. */
  big?: boolean
  /** Acabou de sair da folha em branco. */
  fresh?: boolean
  onStar: () => void
}

/** Uma nota no mural: uma folha com o começo do texto como ele é, inclusive as caixas marcadas. */
export function NoteSheet({ note, data, to, query, big = false, fresh = false, onStar }: Props) {
  const space = data.spaces.get(note.workspace_id)
  const moving = useViewTransitionState(to)
  const when = editedText(note, data.clock)
  const today = when === 'agora' || when.startsWith('há')
  return (
    <article
      data-sheet={note.id}
      style={{ '--c': space?.css, ...(moving ? { viewTransitionName: 'folha' } : {}) } as CSSProperties}
      className={cn(
        'group/sheet relative flex min-w-0 flex-col overflow-hidden [overflow-wrap:anywhere] note-sheet transition-[translate,box-shadow] duration-(--dur-hover) ease-glass hover:-translate-y-0.5 hover:note-sheet-up',
        big
          ? 'col-span-2 gap-2 rounded-[18px] px-[18px] pt-[17px] pb-3 max-md:h-[216px] md:gap-2.5 md:rounded-[20px] md:px-6 md:pt-[22px] md:pb-4'
          : 'gap-1.5 rounded-[18px] px-3.5 pt-3.5 pb-[11px] max-md:h-[204px] md:gap-2 md:rounded-[20px] md:px-[18px] md:pt-[17px] md:pb-3.5',
        fresh && 'animate-land',
      )}
    >
      <h2
        className={cn(
          'm-0 font-display font-semibold',
          big
            ? 'text-[18.5px] leading-[1.3] tracking-[-0.025em] md:text-[21px]'
            : 'text-[15px] leading-[1.3] tracking-[-0.015em] md:text-[16px]',
        )}
      >
        <Link
          to={to}
          viewTransition={!isCalm()}
          className={cn(
            'line-clamp-2 pr-[26px] no-underline outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:shadow-none focus-visible:after:shadow-focus focus-visible:after:inset-ring-2 focus-visible:after:inset-ring-accent',
            note.title.trim() ? 'text-fg-1' : 'font-medium text-fg-2',
          )}
        >
          <Hit text={nameOf(note)} query={query} />
        </Link>
      </h2>
      <StarButton
        on={note.favorite}
        name={nameOf(note)}
        onClick={onStar}
        className={cn(
          'absolute top-1 right-1 z-1',
          !note.favorite &&
            'opacity-0 group-hover/sheet:opacity-100 focus-visible:opacity-100 max-lg:hidden pointer-coarse:hidden',
        )}
      />
      <div
        className={cn(
          'min-h-0 flex-1 overflow-hidden text-fg-2 fade-foot',
          big
            ? 'text-[13.5px] leading-normal max-md:flex max-md:flex-col max-md:gap-[5px] md:columns-2 md:gap-7 md:text-[14.5px] md:[column-fill:auto] md:[&>*]:mb-1.5 md:[&>*]:break-inside-avoid'
            : 'flex flex-col gap-[5px] text-[12.5px] leading-normal md:text-[13px]',
        )}
      >
        {previewOf(note, query, big ? 12 : 8).map((block) => (
          <Piece key={block.line} block={block} data={data} query={query} big={big} />
        ))}
      </div>
      <p className="m-0 flex items-center gap-1.5 text-[12px] whitespace-nowrap text-fg-3 md:gap-2 md:text-[12.5px]">
        <Dot className={space?.dotClass ?? 'bg-fg-3'} />
        <span className="truncate">{data.homeOf(note)}</span>
        <span className={cn('ml-auto tabular', big && today && 'font-semibold text-lume')}>{when}</span>
      </p>
    </article>
  )
}

const Hit = ({ text, query }: { text: string; query: string }) => {
  const [before, hit, after] = splitHit(text, query)
  if (!hit) return text
  return (
    <>
      {before}
      <mark className="rounded-[4px] bg-hit px-0.5 text-lume">{hit}</mark>
      {after}
    </>
  )
}

function Piece({ block, data, query, big }: { block: Block; data: NotesData; query: string; big: boolean }) {
  const text = <Hit text={block.text} query={query} />
  if (block.kind === 'heading')
    return (
      <p
        className={cn(
          'm-0 mt-[3px] shrink-0 font-display font-semibold text-fg-1 md:break-after-avoid',
          big ? 'text-[13.5px] md:text-[14.5px]' : 'text-[13px]',
        )}
      >
        {text}
      </p>
    )
  if (block.kind === 'code')
    return (
      <code className="block shrink-0 overflow-hidden font-mono text-[12px] leading-[1.55] whitespace-pre text-paper-code">
        {text}
      </code>
    )
  if (block.kind === 'quote')
    return <p className="m-0 shrink-0 border-l-2 border-line-strong pl-2.5">{text}</p>
  if (block.kind === 'text') return <p className="m-0 shrink-0">{text}</p>
  const item = block.kind === 'item' ? stateOf(block, data.find) : null
  return (
    <p className="m-0 flex shrink-0 gap-[9px]">
      <i
        aria-hidden="true"
        className={cn(
          'shrink-0',
          item
            ? cn(
                'mt-1 size-3',
                item.task || (block.taskId && !item.only) ? 'rounded-full' : 'rounded-[3.5px]',
                item.done ? 'bg-agenda-bar' : 'inset-ring-[1.25px] inset-ring-fg-1/45',
              )
            : 'mt-2 mr-0.5 ml-[3px] size-1 rounded-full bg-fg-3',
        )}
      />
      <span className={cn('min-w-0', item?.done && 'text-fg-3 line-through')}>
        {item?.done ? <span className="sr-only">Feito: </span> : null}
        {text}
      </span>
    </p>
  )
}
