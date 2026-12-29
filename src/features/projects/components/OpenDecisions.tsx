import { useId, useState } from 'react'
import { Link } from 'react-router'

import { Pane, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'

import { type Decision, limitText, openOnes } from '../decisions'
import { useProjects } from '../hooks'
import { isClosed } from '../overview'
import { type Project } from '../types'
import { useDecisionActions, useDecisions } from '../useDecisions'
import { ForkGlyph } from './forks'
import { TextLink } from './parts'

const SHOWN = 4

/**
 * As decisões em aberto dos projetos, para a Revisão. É o mesmo registro da aba Decisões: escolher aqui já
 * decide, e nada vira tarefa. Sem nenhuma, o bloco não aparece.
 */
export function OpenDecisions({
  today,
  inSpace,
}: {
  today: string
  inSpace: (workspaceId: string) => boolean
}) {
  const decisions = useDecisions()
  const projects = useProjects()
  const actions = useDecisionActions()
  const refocus = useFocusKeeper()
  const [all, setAll] = useState(false)

  const byId = new Map(
    (projects.data ?? []).filter((p) => !isClosed(p) && inSpace(p.workspace_id)).map((p) => [p.id, p]),
  )
  const open = openOnes(decisions.data ?? []).flatMap((decision) => {
    const project = byId.get(decision.project_id)
    return project ? [{ decision, project }] : []
  })
  if (!open.length) return null
  const shown = all ? open : open.slice(0, SHOWN)

  return (
    <Pane aria-label="Decisões em aberto" className="gap-0! overflow-clip px-0! pb-0!">
      <header className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 px-[18px] pb-3.5 md:px-5">
        <h2
          tabIndex={-1}
          data-open-decisions=""
          className="m-0 font-display text-[18px] leading-tight font-semibold tracking-[-0.02em] focus-visible:shadow-none"
        >
          Decisões em aberto{' '}
          <span className="font-sans text-[13px] font-medium tracking-normal text-fg-3 tabular">
            {open.length}
          </span>
        </h2>
        <p className="m-0 text-[13px] text-fg-3">Um toque na opção já decide</p>
      </header>
      <ul className="m-0 list-none p-0">
        {shown.map(({ decision, project }) => (
          <Row
            key={decision.id}
            decision={decision}
            project={project}
            today={today}
            onDecide={(option) => {
              refocus('[data-open-decisions]')
              actions.decide(decision, option)
            }}
          />
        ))}
      </ul>
      {open.length > shown.length ? (
        <div className="border-t border-divider px-[18px] py-1 md:px-5">
          <TextLink onClick={() => setAll(true)}>
            Mais {open.length - shown.length}
            <span className="sr-only"> em aberto</span>
          </TextLink>
        </div>
      ) : null}
    </Pane>
  )
}

function Row({
  decision,
  project,
  today,
  onDecide,
}: {
  decision: Decision
  project: Project
  today: string
  onDecide: (option: string) => void
}) {
  const id = useId()
  const limit = limitText(decision.due_on, today)
  const where = `/projetos/${project.id}?ver=decisoes`
  return (
    <li
      data-open-decision={decision.id}
      className="grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2 border-t border-divider px-[18px] py-3 md:px-5 min-[73.75rem]:grid-cols-[20px_minmax(0,1fr)_minmax(0,1.3fr)]"
    >
      <ForkGlyph open />
      <div className="min-w-0">
        <h3 id={`${id}-pergunta`} className="m-0 text-[14.5px] leading-snug font-semibold wrap-anywhere">
          {decision.question}
        </h3>
        <p className="m-0 text-[13px] text-fg-3">
          {project.name}
          {limit ? (
            <>
              {' '}
              ·{' '}
              <span className={cn('font-semibold', limit.late ? 'text-danger-soft' : 'text-violet-soft')}>
                {limit.text}
              </span>
            </>
          ) : null}
        </p>
      </div>
      <div
        role="group"
        aria-labelledby={`${id}-pergunta`}
        className="col-start-2 flex flex-wrap items-center gap-2 min-[73.75rem]:col-start-3 min-[73.75rem]:justify-end"
      >
        {decision.options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onDecide(option)}
            className="min-h-11 max-w-full cursor-pointer rounded-[16px] border-0 bg-option px-4 py-1.5 text-left text-[14px] leading-tight font-semibold wrap-anywhere text-fg-1 inset-ring inset-ring-line-strong hover:bg-option-hover focus-visible:shadow-focus"
          >
            {option}
          </button>
        ))}
        <Link
          to={where}
          className={cn(quietButton, 'text-fg-2!', !decision.options.length && 'max-[73.74rem]:-ml-2')}
        >
          {decision.options.length ? 'Abrir' : 'Escrever as opções'}
          <span className="sr-only">: {decision.question}</span>
        </Link>
      </div>
    </li>
  )
}
