import { type FormEvent, type ReactNode, useId, useState } from 'react'

import { Button, IconCheck, Input } from '@/components/ui'
import { cn } from '@/lib/cn'

import { colorOf, workspaceColorClasses, workspaceIconLabels, workspaceIcons } from '../appearance'
import { WORKSPACE_COLORS, WORKSPACE_ICONS, type WorkspaceColor, type WorkspaceIcon } from '../types'

export type WorkspaceDraft = { name: string; color: WorkspaceColor; icon: WorkspaceIcon }

type Props = {
  initial: WorkspaceDraft
  submitLabel: string
  onSubmit: (draft: WorkspaceDraft) => void
  /** Ações extras ao lado de salvar (Arquivar, Excluir). */
  extra?: ReactNode
}

const NAME_MAX = 60

/** Nome, cor e ícone de um espaço. Serve para criar e para editar. */
export function WorkspaceForm({ initial, submitLabel, onSubmit, extra }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | undefined>()
  const groupId = useId()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) {
      setError('Dê um nome ao espaço.')
      return
    }
    onSubmit({ ...draft, name })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5" noValidate>
      <Input
        label="Nome"
        value={draft.name}
        maxLength={NAME_MAX}
        data-autofocus={initial.name ? undefined : true}
        error={error}
        onChange={(event) => {
          setDraft({ ...draft, name: event.target.value })
          if (error) setError(undefined)
        }}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-caption text-fg-2">Cor</legend>
        <div className="flex flex-wrap gap-2">
          {WORKSPACE_COLORS.map((color) => {
            const c = workspaceColorClasses[color]
            const checked = draft.color === color
            return (
              <label
                key={color}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] has-focus-visible:shadow-focus',
                  checked
                    ? 'border-line-strong bg-fill-active text-fg-1'
                    : 'border-line text-fg-2 hover:bg-hover',
                )}
              >
                <input
                  type="radio"
                  name={`${groupId}-cor`}
                  value={color}
                  checked={checked}
                  onChange={() => setDraft({ ...draft, color })}
                  className="sr-only"
                />
                <span aria-hidden="true" className={cn('size-3.5 rounded-full', c.dot)} />
                {c.label}
                {checked ? <IconCheck size={14} className="text-fg-1" /> : null}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-caption text-fg-2">Ícone</legend>
        <div className="flex flex-wrap gap-2">
          {WORKSPACE_ICONS.map((icon) => {
            const Icon = workspaceIcons[icon]
            const checked = draft.icon === icon
            return (
              <label
                key={icon}
                title={workspaceIconLabels[icon]}
                className={cn(
                  'grid size-11 cursor-pointer place-items-center rounded-full border has-focus-visible:shadow-focus',
                  checked
                    ? cn('border-line-strong', colorOf(draft.color).tint, colorOf(draft.color).text)
                    : 'border-line text-fg-2 hover:bg-hover',
                )}
              >
                <input
                  type="radio"
                  name={`${groupId}-icone`}
                  value={icon}
                  checked={checked}
                  onChange={() => setDraft({ ...draft, icon })}
                  className="sr-only"
                  aria-label={workspaceIconLabels[icon]}
                />
                <Icon size={18} />
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-2">
        <Button type="submit" className="flex-1">
          {submitLabel}
        </Button>
        {extra}
      </div>
    </form>
  )
}
