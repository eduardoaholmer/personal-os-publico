import { type FormEvent, useId, useRef, useState } from 'react'

import { type Anchor, Button, fieldClass, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type NoteFolder } from '../types'
import { type Space } from '../useNotesData'
import { SpaceChips } from './parts'

type Props = {
  /** `null` é fechado; sem `folder`, uma pasta nova. */
  target: { folder: NoteFolder | null } | null
  anchor: Anchor
  spaces: Space[]
  space: string | undefined
  onClose: () => void
  onSave: (folder: NoteFolder | null, name: string, workspaceId: string) => void
  onRemove: (folder: NoteFolder) => void
}

/** Criar, renomear ou apagar uma pasta. */
export function FolderCard({ target, anchor, onClose, ...props }: Props) {
  return (
    <Popover
      open={target !== null}
      onClose={onClose}
      anchor={anchor}
      title={target?.folder ? 'Editar pasta' : 'Nova pasta'}
      quiet
    >
      {target ? <Form key={target.folder?.id ?? 'nova'} folder={target.folder} {...props} /> : null}
    </Popover>
  )
}

function Form({
  folder,
  spaces,
  space,
  onSave,
  onRemove,
}: Omit<Props, 'target' | 'anchor' | 'onClose'> & { folder: NoteFolder | null }) {
  const id = useId()
  const [name, setName] = useState(folder?.name ?? '')
  const [chosen, setChosen] = useState(folder?.workspace_id ?? space ?? spaces[0]?.id)
  const [missing, setMissing] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim() && chosen) return onSave(folder, name.trim(), chosen)
    setMissing(true)
    field.current?.focus()
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      <div>
        <label htmlFor={id} className="sr-only">
          Nome da pasta
        </label>
        <input
          ref={field}
          id={id}
          data-autofocus=""
          value={name}
          maxLength={60}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Nome da pasta"
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-erro` : undefined}
          onChange={(event) => {
            setName(event.target.value)
            setMissing(false)
          }}
          className={cn(fieldClass, 'min-h-[50px] rounded-card! px-4! text-[16px]!')}
        />
        {missing ? (
          <p id={`${id}-erro`} className="m-0 pt-1.5 text-caption font-medium text-danger-fg">
            ! Dê um nome à pasta
          </p>
        ) : null}
      </div>
      {folder ? null : <SpaceChips spaces={spaces} chosen={chosen} onChoose={setChosen} />}
      <Button type="submit" className="self-start">
        {folder ? 'Salvar' : 'Criar pasta'}
      </Button>
      {folder ? (
        <div className="-mb-1.5 flex items-center gap-3 border-t border-divider pt-2 text-[13px] text-fg-3">
          As notas dela continuam.
          <button
            type="button"
            onClick={() => onRemove(folder)}
            className="ml-auto min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-1.5 text-[13px] font-medium text-danger-soft focus-visible:shadow-focus"
          >
            Apagar pasta
          </button>
        </div>
      ) : null}
    </form>
  )
}
