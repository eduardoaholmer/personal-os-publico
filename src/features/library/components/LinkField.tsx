import { type FormEvent, type Ref, useId, useState } from 'react'

import { Button, fieldClass, IconPlus } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useOnceReady } from '@/lib/useOnceReady'

import { useLibraryActions } from '../hooks'
import { MAX_TITLE, MAX_URL, readLink } from '../links'

/** Cola o endereço, Enter, e ele está na banca. O que vier junto do endereço vira o nome. */
export function LinkField({
  home,
  onAdded,
  ref,
  small,
  className,
}: {
  /** O espaço em que o link nasce. */
  home: { id: string; name: string } | undefined
  /** `isNew` diz se entrou agora ou se já estava guardado. */
  onAdded?: (link: { id: string; url: string; isNew: boolean }) => void
  ref?: Ref<HTMLInputElement>
  /** Dentro de outro bloco: o botão é só o sinal de mais. */
  small?: boolean
  className?: string
}) {
  const id = useId()
  const { add } = useLibraryActions()
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState('')

  const { ask, cancel } = useOnceReady(Boolean(home), () => {
    const link = readLink(text, true)
    if (!link || !home) return
    const { url, title } = link
    const { id: added, undo } = add({ url, title, kind: 'read', workspace_id: home.id })
    setText('')
    onAdded?.({ id: added, url, isNew: Boolean(undo) })
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    if (readLink(text, true)) return ask()
    setWrong(
      text.trim()
        ? 'Isso não parece um endereço. Tente algo como site.com.br/artigo'
        : 'Cole o endereço da página',
    )
  }

  return (
    <form noValidate onSubmit={submit} className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex min-w-0 gap-2.5">
        <label htmlFor={id} className="sr-only">
          Cole um link para salvar
        </label>
        <input
          ref={ref}
          id={id}
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={MAX_URL + MAX_TITLE}
          placeholder="Cole um link…"
          value={text}
          aria-invalid={wrong ? true : undefined}
          aria-describedby={wrong ? `${id}-erro` : home ? `${id}-espaco` : undefined}
          onChange={(event) => {
            cancel()
            setWrong('')
            setText(event.target.value)
          }}
          className={cn(
            fieldClass,
            'min-w-0 flex-1 rounded-full! px-[18px]! caret-lume',
            small ? 'h-[46px]' : 'h-[50px] border-cam-field-line! bg-cam-field! text-[16px]!',
          )}
        />
        {home ? (
          <span id={`${id}-espaco`} className="sr-only">
            Entra em {home.name}.
          </span>
        ) : null}
        {small ? (
          <Button type="submit" variant="icon" aria-label="Salvar link">
            <IconPlus size={18} />
          </Button>
        ) : (
          <Button type="submit" className="min-h-[50px]! md:px-6!">
            Salvar
          </Button>
        )}
      </div>
      {wrong ? (
        <p id={`${id}-erro`} role="alert" className="m-0 px-[18px] text-[13.5px] text-warning-fg">
          ! {wrong}
        </p>
      ) : null}
    </form>
  )
}
