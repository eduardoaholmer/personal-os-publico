import { useId } from 'react'

import { type Anchor, fieldClass, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Decision, MAX_QUESTION } from '../decisions'
import { type Milestone } from '../types'
import { DateBox, NameField } from './parts'

type Patch = Partial<Pick<Decision, 'question' | 'due_on' | 'milestone_id'>>

/** A pergunta, até quando decidir e de que marco ela é. */
export function DecisionCard({
  decision,
  milestones,
  anchor,
  onEdit,
  onClose,
}: {
  decision: Decision | undefined
  milestones: Milestone[]
  anchor: Anchor
  onEdit: (patch: Patch) => void
  onClose: () => void
}) {
  const id = useId()
  return (
    <Popover
      open={decision !== undefined}
      onClose={onClose}
      anchor={anchor}
      beside
      quiet
      title={<span>Decisão</span>}
    >
      {decision ? (
        <>
          <NameField
            key={decision.id}
            label="Pergunta"
            value={decision.question}
            max={MAX_QUESTION}
            onSave={(question) => onEdit({ question })}
          />
          <DateBox label="Decidir até" value={decision.due_on} onSave={(due_on) => onEdit({ due_on })} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-marco`} className="text-[12px] text-fg-3">
              Marco
            </label>
            <select
              id={`${id}-marco`}
              value={
                milestones.some((m) => m.id === decision.milestone_id) ? (decision.milestone_id ?? '') : ''
              }
              onChange={(event) => onEdit({ milestone_id: event.target.value || null })}
              className={cn(fieldClass, '[&>option]:bg-surface-solid')}
            >
              <option value="">Sem marco</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
    </Popover>
  )
}
