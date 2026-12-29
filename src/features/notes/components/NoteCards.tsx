import { type FormEvent, useState } from 'react'

import { type Anchor, fieldClass, IconCode, IconNote, IconProjects, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { tagsOf, useNoteMutations } from '../hooks'
import { type Note } from '../types'
import { type NotesData } from '../useNotesData'
import { ChoiceChip, Dot } from './parts'

type CardProps = { open: boolean; anchor: Anchor; onClose: () => void }

const row =
  'flex min-h-[46px] w-full cursor-pointer items-center gap-[11px] rounded-item border-0 bg-transparent px-2.5 text-left text-[14px] font-medium text-fg-1 hover:bg-fill-active focus-visible:shadow-focus'

export function NoteMenu({
  name,
  mode,
  onWhere,
  onTags,
  onMode,
  onTrash,
  ...card
}: CardProps & {
  name: string
  mode: 'rich' | 'md'
  onWhere: () => void
  onTags: () => void
  onMode: () => void
  onTrash: () => void
}) {
  return (
    <Popover {...card} title={<span className="truncate">{name}</span>} quiet>
      <div className="-mx-2 flex flex-col">
        <button type="button" data-autofocus="" onClick={onWhere} className={row}>
          <IconProjects size={18} className="text-fg-2" />
          Mudar de pasta
        </button>
        <button type="button" onClick={onTags} className={row}>
          <IconNote size={18} className="text-fg-2" />
          Etiquetas
        </button>
        <button type="button" onClick={onMode} className={row}>
          <IconCode size={18} className="text-fg-2" />
          {mode === 'md' ? 'Ver como texto' : 'Ver em Markdown'}
        </button>
      </div>
      <div className="-mb-1.5 flex justify-end border-t border-divider pt-2">
        <button
          type="button"
          onClick={onTrash}
          className="min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-1.5 text-[13px] font-medium text-danger-soft focus-visible:shadow-focus"
        >
          Mover para a lixeira
        </button>
      </div>
    </Popover>
  )
}

/** Espaço e pasta de uma vez: cada espaço com as pastas dele. */
export function WhereCard({ note, data, ...card }: CardProps & { note: Note; data: NotesData }) {
  const { update } = useNoteMutations()
  const folders = [...data.folders.values()]
  return (
    <Popover {...card} title="Onde ela fica" quiet>
      {[...data.spaces.values()].map((space) => {
        const here = note.workspace_id === space.id
        const move = (folder_id: string | null) =>
          update.mutate({ id: note.id, patch: { workspace_id: space.id, folder_id } })
        const inside = folders.filter((folder) => folder.workspace_id === space.id)
        const loose = here && !inside.some((folder) => folder.id === note.folder_id)
        return (
          <section key={space.id} aria-label={space.name} className="flex flex-col gap-2.5">
            <h3 className="m-0 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[-0.01em]">
              <Dot className={space.dotClass} />
              {space.name}
            </h3>
            <div className="flex flex-wrap gap-2">
              <ChoiceChip chosen={loose} autoFocusIn={loose} onClick={() => move(null)}>
                Sem pasta
              </ChoiceChip>
              {inside.map((folder) => {
                const chosen = here && folder.id === note.folder_id
                return (
                  <ChoiceChip
                    key={folder.id}
                    chosen={chosen}
                    autoFocusIn={chosen}
                    onClick={() => move(folder.id)}
                  >
                    {folder.name}
                  </ChoiceChip>
                )
              })}
            </div>
          </section>
        )
      })}
    </Popover>
  )
}

const MAX_TAG = 30

export function TagsCard({ note, notes, ...card }: CardProps & { note: Note; notes: Note[] }) {
  const { update } = useNoteMutations()
  const [typed, setTyped] = useState('')
  const set = (tags: string[]) => update.mutate({ id: note.id, patch: { tags } })
  const all = [...new Set([...tagsOf(notes), ...note.tags])]

  function add(event: FormEvent) {
    event.preventDefault()
    const tag = typed.trim().replace(/^#/, '').toLocaleLowerCase('pt-BR').slice(0, MAX_TAG)
    setTyped('')
    if (tag && !note.tags.includes(tag)) set([...note.tags, tag])
  }

  return (
    <Popover {...card} title="Etiquetas" quiet>
      {all.length ? (
        <div role="group" aria-label="Etiquetas" className="flex flex-wrap gap-2">
          {all.map((tag) => {
            const chosen = note.tags.includes(tag)
            return (
              <ChoiceChip
                key={tag}
                chosen={chosen}
                onClick={() => set(chosen ? note.tags.filter((t) => t !== tag) : [...note.tags, tag])}
              >
                #{tag}
              </ChoiceChip>
            )
          })}
        </div>
      ) : null}
      <form onSubmit={add}>
        <input
          data-autofocus=""
          aria-label="Nova etiqueta"
          value={typed}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Nova etiqueta e Enter"
          onChange={(event) => setTyped(event.target.value)}
          className={cn(fieldClass, 'min-h-12')}
        />
      </form>
    </Popover>
  )
}
