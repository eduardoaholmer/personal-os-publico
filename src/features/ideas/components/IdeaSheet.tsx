import { useId, useState } from 'react'

import { fieldClass, FormSheet, PropSelect } from '@/components/ui'
import { cn } from '@/lib/cn'
import { localDateKey, shortDate } from '@/lib/dates'

import { type IdeaActions, type IdeaOverview } from '../hooks'
import { type Idea } from '../types'

/** Mudar o texto da ideia, o espaço e as anotações. As respostas ficam na foto. */
export function IdeaSheet({
  idea,
  overview,
  actions,
  onClose,
}: {
  idea: Idea
  overview: IdeaOverview
  actions: IdeaActions
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState({
    title: idea.title,
    notes: idea.notes,
    workspace_id: idea.workspace_id,
  })
  const [missing, setMissing] = useState(false)
  const set = (patch: Partial<typeof draft>) => setDraft((now) => ({ ...now, ...patch }))
  const { today, timeZone, spaces } = overview

  function save() {
    const next = {
      ...draft,
      title: draft.title.replace(/\s+/g, ' ').trim(),
      notes: draft.notes.trim(),
    }
    if (!next.title) return setMissing(true)
    const patch = Object.fromEntries(
      Object.entries(next).filter(([key, value]) => idea[key as keyof typeof next] !== value),
    ) as Partial<typeof draft>
    if (Object.keys(patch).length) actions.edit(idea, patch)
    onClose()
  }

  return (
    <FormSheet title="Editar a ideia" submit="Salvar" onSubmit={save} onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-t`} className="text-caption font-medium text-fg-2">
          A ideia em uma linha
        </label>
        <textarea
          id={`${id}-t`}
          rows={2}
          maxLength={300}
          value={draft.title}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-e` : undefined}
          onChange={(event) => {
            setMissing(false)
            set({ title: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            save()
          }}
          className={cn(
            fieldClass,
            'field-sizing-content min-h-[74px] resize-none py-3! font-display text-[18px]! leading-[1.35]! font-semibold',
          )}
        />
        {missing ? (
          <p id={`${id}-e`} className="m-0 text-caption font-medium text-danger-fg">
            ! Escreva a ideia.
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-n`} className="text-caption font-medium text-fg-2">
          Anotações
        </label>
        <textarea
          id={`${id}-n`}
          rows={5}
          maxLength={10000}
          value={draft.notes}
          placeholder="O que mais você já sabe sobre ela"
          onChange={(event) => set({ notes: event.target.value })}
          className={cn(fieldClass, 'field-sizing-content min-h-[132px] resize-none py-3! leading-normal!')}
        />
      </div>
      <div>
        <PropSelect
          label="Espaço"
          value={draft.workspace_id}
          onChange={(event) => set({ workspace_id: event.target.value })}
        >
          {[...spaces.values()].map((space) => (
            <option key={space.id} value={space.id}>
              {space.name}
            </option>
          ))}
        </PropSelect>
      </div>
      <p className="m-0 text-[13px] text-fg-3">
        Anotada em {shortDate(localDateKey(new Date(idea.created_at), timeZone), Number(today.slice(0, 4)))}.
      </p>
    </FormSheet>
  )
}
