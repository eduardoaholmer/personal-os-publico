import { useId, useState } from 'react'

import { fieldClass, FormSheet } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type SavedLink } from '../types'

/** Escrever ou mudar, depois, o que ficou de um link já lido. */
export function LineSheet({
  link,
  onSave,
  onClose,
}: {
  link: SavedLink
  onSave: (line: string) => void
  onClose: () => void
}) {
  const id = useId()
  const [line, setLine] = useState(link.takeaway)
  function save() {
    onSave(line)
    onClose()
  }
  return (
    <FormSheet title="O que ficou" submit="Guardar" onSubmit={save} onClose={onClose}>
      <p id={`${id}-t`} className="m-0 text-[15px] leading-normal wrap-anywhere text-fg-2">
        {link.title}
      </p>
      <label htmlFor={id} className="sr-only">
        O que ficou
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={600}
        value={line}
        aria-describedby={`${id}-t`}
        placeholder="Uma linha para você lembrar depois"
        onChange={(event) => setLine(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
          event.preventDefault()
          save()
        }}
        className={cn(
          fieldClass,
          'field-sizing-content min-h-[104px] resize-none py-3! text-[16px]! leading-normal!',
        )}
      />
    </FormSheet>
  )
}
