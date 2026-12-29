import { useState } from 'react'
import { Link } from 'react-router'

import { Pane, PaneTitle, quietButton } from '@/components/ui'

import { type IdeaActions, type IdeaOverview, type Outcome, useOutcomes } from '../hooks'
import { Photo } from './parts'

/** Quantos quadros entram de cada vez. */
const SHOWN = 12

/** O filme das que saíram do papel, com o andamento do que viraram. */
export function Film({ overview, actions }: { overview: IdeaOverview; actions: IdeaActions }) {
  const [limit, setLimit] = useState(SHOWN)
  const outcomes = useOutcomes(overview.became)
  if (!outcomes.length) return null
  return (
    <Pane aria-label="Saíram do papel">
      <PaneTitle side={`${outcomes.length} até hoje`}>Saíram do papel</PaneTitle>
      <div className="-mx-[18px] no-scrollbar overflow-x-auto px-[18px] md:-mx-[22px] md:px-[22px]">
        <ul className="m-0 flex w-max min-w-full list-none gap-2.5 rounded-[6px] px-3 py-[23px] film">
          {outcomes.slice(0, limit).map((outcome) => (
            <li
              key={outcome.idea.id}
              className="relative aspect-[200/132] w-[178px] max-w-[300px] shrink-0 grow overflow-hidden rounded-[4px] bg-photo-blank md:w-[196px]"
            >
              <Frame outcome={outcome} overview={overview} onBack={() => actions.back(outcome.idea)} />
            </li>
          ))}
          {outcomes.length > limit ? (
            <li className="flex shrink-0 items-center">
              <button type="button" className={quietButton} onClick={() => setLimit(limit + SHOWN)}>
                Ver mais {outcomes.length - limit}
              </button>
            </li>
          ) : null}
        </ul>
      </div>
    </Pane>
  )
}

function Frame({
  outcome: { idea, kind, to, name, state, percent },
  overview,
  onBack,
}: {
  outcome: Outcome
  overview: IdeaOverview
  onBack: () => void
}) {
  const photo = (
    <Photo
      idea={idea}
      space={overview.spaces.get(idea.workspace_id)}
      size="frame"
      step={3}
      faded={!state}
      className="absolute inset-0 size-full"
    />
  )
  const caption = (
    <>
      <span className="line-clamp-2 font-display text-[14px] leading-tight font-semibold tracking-[-0.015em] wrap-anywhere">
        {name}
      </span>
      <span className="text-[12.5px] leading-[1.35] text-fg-2">
        {state ?? (kind === 'project' ? 'O projeto foi apagado' : 'A tarefa foi apagada')}
      </span>
    </>
  )
  const shade = 'absolute inset-x-0 bottom-0 flex flex-col gap-[3px] film-shade px-3 pt-[34px] text-fg-1'
  if (!state)
    return (
      <>
        {photo}
        <div className={shade}>
          {caption}
          <button type="button" className={`${quietButton} -ml-2 self-start`} onClick={onBack}>
            Voltar ao varal<span className="sr-only">: {idea.title}</span>
          </button>
        </div>
      </>
    )
  return (
    <Link
      to={to}
      className="absolute inset-0 text-fg-1 no-underline focus-visible:inset-ring-3 focus-visible:inset-ring-accent"
    >
      {photo}
      <span className={`${shade} pb-[11px]`}>
        {caption}
        {percent === null ? null : (
          <span aria-hidden="true" className="mt-[3px] h-1 overflow-hidden rounded-full bg-fill-active">
            <span className="block h-full rounded-full bg-print-mark" style={{ width: `${percent}%` }} />
          </span>
        )}
      </span>
    </Link>
  )
}
