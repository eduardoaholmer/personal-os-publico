import { type FormEvent, useEffect, useId, useRef, useState } from 'react'

import { type Anchor, Button, fieldClass, Pane, Popover } from '@/components/ui'
import { cn } from '@/lib/cn'

import { Dot } from './parts'

export type SpaceOption = { id: string; name: string; dotClass: string }

type Props = {
  spaces: SpaceOption[]
  /** O espaço do filtro em uso, ou o primeiro. */
  space: string
  onCreate: (name: string, workspaceId: string) => void
}

/** "+ Projeto": um nome e um espaço. O resto se escreve depois, na página dele. */
export function NewProjectCard({
  open,
  anchor,
  onClose,
  ...props
}: Props & { open: boolean; anchor: Anchor; onClose: () => void }) {
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} title="Novo projeto" quiet>
      <CardForm {...props} />
    </Popover>
  )
}

function CardForm({ spaces, space, onCreate }: Props) {
  const [chosen, setChosen] = useState(space)
  const { field, submit } = useName((name) => onCreate(name, chosen))
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      <NameInput {...field} placeholder="O que você quer terminar?" autoFocusIn />
      <SpaceChips spaces={spaces} chosen={chosen} onChoose={setChosen} />
      <Button type="submit" className="self-start">
        Criar projeto
      </Button>
    </form>
  )
}

function SpaceChips({
  spaces,
  chosen,
  onChoose,
}: {
  spaces: SpaceOption[]
  chosen: string
  onChoose: (id: string) => void
}) {
  return (
    <div role="group" aria-label="Espaço" className="flex flex-wrap gap-2">
      {spaces.map((space) => (
        <button
          key={space.id}
          type="button"
          aria-pressed={space.id === chosen}
          onClick={() => onChoose(space.id)}
          className={cn(
            'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-[15px] text-[13.5px] font-medium focus-visible:shadow-focus',
            space.id === chosen
              ? 'border-line-strong bg-fill-active text-fg-1'
              : 'border-line bg-fill text-fg-2 hover:text-fg-1',
          )}
        >
          <Dot className={space.dotClass} />
          {space.name}
        </button>
      ))}
    </div>
  )
}

/** Nada aberto ainda: a tela começa pela pergunta. */
export function FirstProject({
  spaces,
  space,
  filteredName,
  focus,
  onCreate,
}: Props & { filteredName?: string; /** Veio de "Novo projeto" em outra tela. */ focus: boolean }) {
  const [chosen, setChosen] = useState(space)
  const { field, submit } = useName((name) => onCreate(name, filteredName ? space : chosen))
  const { ref } = field
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus, ref])
  return (
    <Pane aria-label="Primeiro projeto" className="gap-5! py-6! md:p-8!">
      <div className="flex flex-col gap-2">
        <h2 className="m-0 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] md:text-[28px]">
          {filteredName ? `Nenhum projeto em ${filteredName}` : 'O que você quer terminar?'}
        </h2>
        <p className="m-0 max-w-[640px] text-[15px] text-fg-2">
          Um projeto junta as tarefas de uma mesma entrega. Os marcos mostram quanto falta, e o progresso vem
          do que você conclui.
        </p>
      </div>
      <form noValidate onSubmit={submit} className="flex max-w-[640px] flex-col gap-3.5">
        <div className="flex gap-2.5 max-md:flex-col md:items-start">
          <div className="min-w-0 flex-1">
            <NameInput {...field} placeholder="Ex.: site novo da cliente" />
          </div>
          <Button type="submit" className="min-h-[50px]!">
            Criar projeto
          </Button>
        </div>
        {filteredName ? null : <SpaceChips spaces={spaces} chosen={chosen} onChoose={setChosen} />}
      </form>
    </Pane>
  )
}

function useName(onName: (name: string) => void) {
  const [value, setValue] = useState('')
  const [missing, setMissing] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  return {
    field: {
      ref,
      value,
      missing,
      onText: (text: string) => {
        setValue(text)
        setMissing(false)
      },
    },
    submit: (event: FormEvent) => {
      event.preventDefault()
      const name = value.trim()
      if (name) return onName(name)
      setMissing(true)
      ref.current?.focus()
    },
  }
}

function NameInput({
  ref,
  value,
  missing,
  onText,
  placeholder,
  autoFocusIn = false,
}: ReturnType<typeof useName>['field'] & { placeholder: string; autoFocusIn?: boolean }) {
  const id = useId()
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Nome do projeto
      </label>
      <input
        ref={ref}
        id={id}
        data-autofocus={autoFocusIn ? '' : undefined}
        value={value}
        maxLength={120}
        autoComplete="off"
        enterKeyHint="done"
        placeholder={placeholder}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${id}-erro` : undefined}
        onChange={(event) => onText(event.target.value)}
        className={cn(fieldClass, 'min-h-[50px] rounded-card! px-4! text-[16px]!')}
      />
      {missing ? (
        <p id={`${id}-erro`} className="m-0 pt-1.5 text-caption font-medium text-danger-fg">
          ! Dê um nome ao projeto
        </p>
      ) : null}
    </>
  )
}
