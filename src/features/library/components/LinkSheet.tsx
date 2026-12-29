import { useId, useState } from 'react'

import { fieldClass, FormSheet, Input, PropSelect } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type SavedLinkPatch } from '../api'
import { type LibraryActions, type LibraryOverview } from '../hooks'
import { cleanUrl, titleFromUrl } from '../links'
import { type LinkMedium, mediumOf } from '@/lib/web-links'

import { mediumIn } from '../pile'
import { type SavedLink } from '../types'

/** Um link por inteiro, ou um atalho novo: o endereço, o nome e onde ele fica. */
export function LinkSheet({
  link,
  overview,
  actions,
  onClose,
}: {
  /** Sem link, é um atalho novo. */
  link?: SavedLink
  overview: LibraryOverview
  actions: LibraryActions
  onClose: () => void
}) {
  const id = useId()
  const { shortcuts, spaces, home } = overview
  const [draft, setDraft] = useState({
    url: link?.url ?? '',
    title: link?.title ?? '',
    notes: link?.notes ?? '',
    type:
      !link || link.kind === 'shortcut' ? ('shortcut' as const) : (mediumIn(link) as LinkMedium | 'shortcut'),
    workspace_id: link?.workspace_id ?? home?.id ?? '',
  })
  const spot = shortcuts.findIndex((s) => s.id === link?.id)
  const [place, setPlace] = useState(spot)
  const [wrong, setWrong] = useState(false)
  const set = (patch: Partial<typeof draft>) => setDraft((now) => ({ ...now, ...patch }))
  const isShortcut = draft.type === 'shortcut'

  function save() {
    const url = cleanUrl(draft.url)
    setWrong(!url)
    if (!url) return
    const title = draft.title.replace(/\s+/g, ' ').trim() || titleFromUrl(url)
    const { type, workspace_id } = draft
    const kind = type === 'shortcut' ? type : 'read'
    const next = { url, title, notes: draft.notes.trim(), workspace_id }
    if (!link) actions.add({ ...next, kind })
    else {
      // O tipo que o endereço já conta não precisa ser guardado.
      const medium = type === 'shortcut' || type === mediumOf(url) ? null : type
      const patch: SavedLinkPatch = Object.fromEntries(
        Object.entries({ ...next, medium }).filter(
          ([key, value]) => link[key as keyof typeof next] !== value,
        ),
      )
      if (kind !== link.kind) Object.assign(patch, actions.turnInto(kind))
      if (Object.keys(patch).length) actions.edit(link, patch)
      if (kind === 'shortcut' && spot >= 0 && place !== spot) actions.move(link, shortcuts, place)
    }
    onClose()
  }

  return (
    <FormSheet
      title={link ? (link.kind === 'shortcut' ? 'Editar o atalho' : 'Editar o link') : 'Novo atalho'}
      submit={link ? 'Salvar' : 'Criar atalho'}
      onSubmit={save}
      onDelete={
        link
          ? () => {
              actions.discard(link)
              onClose()
            }
          : undefined
      }
      onClose={onClose}
    >
      <Input
        label={isShortcut ? 'Nome' : 'Título'}
        autoComplete="off"
        maxLength={300}
        value={draft.title}
        hint={link ? undefined : 'Se ficar em branco, vale o do endereço.'}
        onChange={(event) => set({ title: event.target.value })}
      />
      <Input
        label="Endereço"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={2000}
        placeholder="exemplo.com"
        value={draft.url}
        error={wrong ? 'Confira o endereço. Ele começa com https://' : undefined}
        onChange={(event) => {
          setWrong(false)
          set({ url: event.target.value })
        }}
      />
      {isShortcut ? null : (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-n`} className="text-caption text-fg-2">
            Por que vale a pena
          </label>
          <textarea
            id={`${id}-n`}
            rows={3}
            maxLength={2000}
            placeholder="Opcional"
            value={draft.notes}
            onChange={(event) => set({ notes: event.target.value })}
            className={cn(fieldClass, 'field-sizing-content min-h-[104px] resize-none py-3! leading-normal!')}
          />
        </div>
      )}
      <div>
        {link ? (
          <PropSelect
            label="Tipo"
            value={draft.type}
            onChange={(event) => set({ type: event.target.value as typeof draft.type })}
          >
            <option value="read">Para ler</option>
            <option value="watch">Para ver</option>
            <option value="listen">Para ouvir</option>
            <option value="shortcut">Atalho</option>
          </PropSelect>
        ) : null}
        {isShortcut && spot >= 0 && shortcuts.length > 1 ? (
          <PropSelect
            label="Posição"
            value={place}
            onChange={(event) => setPlace(Number(event.target.value))}
          >
            {shortcuts.map((shortcut, i) => (
              <option key={shortcut.id} value={i}>
                {i + 1} de {shortcuts.length}
              </option>
            ))}
          </PropSelect>
        ) : null}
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
    </FormSheet>
  )
}
