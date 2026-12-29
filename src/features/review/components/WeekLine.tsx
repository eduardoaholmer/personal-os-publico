import { type RefObject, useId } from 'react'
import { Link } from 'react-router'

import { ErrorState, Pane, Skeleton } from '@/components/ui'
import { useNoteLine } from '@/features/notes'
import { cn } from '@/lib/cn'

import { type Review } from '../hooks'
import { noteTitle, weekLabel } from '../logic'
import { textButton } from './parts'

type Props = {
  review: Review
  field: RefObject<HTMLTextAreaElement | null>
  onWeek: (week: string) => void
}

/** Uma linha sobre a semana, guardada em Anotações, e as das semanas anteriores. */
export function WeekLine({ review, field, onWeek }: Props) {
  const { notes, reviewed, lines, back } = review
  const id = useId()
  if (notes.isError)
    return (
      <Pane aria-label="Uma linha sobre a semana">
        <ErrorState
          title="Suas anotações não carregaram"
          description="O que você já escreveu está guardado."
          onRetry={notes.refetch}
        />
      </Pane>
    )
  return (
    <Pane
      aria-label="Uma linha sobre a semana"
      className="grid! gap-[22px]! lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-7!"
    >
      <div className="flex min-w-0 flex-col gap-2.5">
        <h2 id={id} className="m-0 font-display text-widget">
          Uma linha sobre {back ? weekLabel(reviewed) : 'a semana'}
        </h2>
        {notes.isPending ? (
          <Skeleton className="h-[130px] rounded-[18px]!" />
        ) : (
          <Sheet key={reviewed} review={review} field={field} labelledBy={id} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="m-0 font-display text-widget">
          {lines.others.some(({ week }) => week > reviewed) ? 'Outras semanas' : 'As anteriores'}
        </h2>
        {lines.others.length ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {lines.others.slice(0, 4).map(({ week, text }) => (
              <li key={week} className="flex border-t border-divider">
                <button
                  type="button"
                  onClick={() => onWeek(week)}
                  className="-mx-2 grid min-h-12 flex-1 cursor-pointer items-baseline gap-x-3 rounded-item border-0 bg-transparent px-2 py-[11px] text-left text-[14.5px] leading-[1.45] text-fg-1 hover:bg-hover focus-visible:shadow-focus md:grid-cols-[108px_minmax(0,1fr)]"
                >
                  <span className="text-[13px] text-fg-3">{weekLabel(week)}</span>{' '}
                  <span className="line-clamp-3 min-w-0 break-words">{text}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13.5px] leading-normal text-fg-2">
            Cada semana guarda a sua. Elas aparecem aqui, da mais nova para a mais antiga.
          </p>
        )}
      </div>
    </Pane>
  )
}

/** A folha tracejada. Enter termina: é uma linha. */
function Sheet({
  review,
  field,
  labelledBy,
}: Pick<Props, 'review' | 'field'> & {
  labelledBy: string
}) {
  const { reviewed, lines, homeSpace } = review
  const hintId = useId()
  const { text, locked, write, finish } = useNoteLine({
    title: noteTitle(reviewed),
    note: lines.note,
    workspaceId: homeSpace,
  })
  const empty = !text
  return (
    <div className="group/line relative flex min-w-0 flex-1 flex-col rounded-[18px] note-blank">
      {empty ? (
        <i
          aria-hidden="true"
          className="pointer-events-none absolute top-[17px] left-[17px] h-[19px] w-0.5 animate-caret bg-lume shadow-lume group-focus-within/line:hidden"
        />
      ) : null}
      <textarea
        ref={field}
        aria-labelledby={labelledBy}
        aria-describedby={hintId}
        value={text}
        readOnly={locked}
        placeholder="O que valeu a pena? O que muda na próxima?"
        onChange={(event) => write(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        className={cn(
          'field-sizing-content min-h-[84px] w-full flex-1 resize-none border-0 bg-transparent px-[17px] pt-[14px] text-[16px] leading-[1.55] text-fg-1 caret-lume outline-none placeholder:text-fg-2 focus-visible:shadow-none',
          empty && 'not-focus:indent-[9px]',
        )}
      />
      <div className="flex min-h-11 items-center pr-2 pb-0.5 pl-[17px] text-[13px] text-fg-3">
        <span id={hintId}>
          {locked ? 'Tem formatação: mude na nota' : lines.note ? 'Salva em Anotações' : 'Fica em Anotações'}
        </span>
        {lines.note ? (
          <Link to={`/anotacoes/${lines.note.id}`} className={cn(textButton, 'ml-auto')}>
            Abrir a nota
          </Link>
        ) : null}
      </div>
    </div>
  )
}
