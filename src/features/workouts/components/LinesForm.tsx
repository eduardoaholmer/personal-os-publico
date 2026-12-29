import { type FormEvent, useId, useRef, useState } from 'react'

import { Button, fieldClass, Input, Pane, toast } from '@/components/ui'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'

import { draftFromLines, type WorkoutDraft } from '../draft'
import { useWorkoutMutations, type WorkoutOverview } from '../hooks'
import { count } from '../labels'
import { freeName, readLines } from '../lines'
import { BarPreview } from './Barbell'

const IDEAS = [
  'Agachamento livre 4x8 40kg',
  'Supino reto 4x8 30kg',
  'Remada baixa 3x10 35kg',
  'Flexão de braço 3x15',
]

type Props = {
  overview: WorkoutOverview
  /** Quantos exercícios cabem em cada barra da prévia. */
  max: number
  /** Exemplos prontos, na primeira ficha. */
  ideas?: string[]
  /** Abriu para escrever: o cursor já entra nas linhas. */
  focus?: boolean
  onCreated: (id: string) => void
  /** Continuar pelos campos, com o que já foi escrito. */
  onFields: (draft: WorkoutDraft) => void
}

/** Montar a ficha escrevendo uma linha por exercício. A barra vai se carregando. */
export function LinesForm({ overview: { workouts }, max, ideas = [], focus, onCreated, onFields }: Props) {
  const { create, update } = useWorkoutMutations()
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const [name, setName] = useState(() => freeName(workouts.map((w) => w.name)))
  const [text, setText] = useState('')
  const [missing, setMissing] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const lines = readLines(text)
  const workspaceId = workspace?.id ?? active[0]?.id ?? ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!lines.length || !workspaceId) {
      setMissing(true)
      field.current?.focus()
      return
    }
    const workout = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      name: name.trim() || freeName(workouts.map((w) => w.name)),
      focus: '',
      exercises: lines.map((line) => ({ id: crypto.randomUUID(), ...line })),
      position: Math.max(0, ...workouts.map((w) => w.position)) + 1,
    }
    create.mutate(workout)
    toast({
      message: 'Ficha criada',
      detail: workout.name,
      actions: [
        {
          label: 'Desfazer',
          onClick: () => update.mutate({ id: workout.id, patch: { deleted_at: new Date().toISOString() } }),
        },
      ],
    })
    onCreated(workout.id)
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5 md:gap-4">
      <div aria-hidden="true" className="min-h-[120px] md:min-h-[176px]">
        {lines.length ? (
          <BarPreview exercises={lines} max={max} />
        ) : (
          <div className="relative flex h-[120px] items-center">
            <i className="block h-2.5 w-full rounded-full metal" />
            <i className="absolute left-[9px] h-[34px] w-1.5 rounded-[4px] bg-collar md:w-[9px]" />
            <i className="absolute right-[9px] h-[34px] w-1.5 rounded-[4px] bg-collar md:w-[9px]" />
          </div>
        )}
      </div>
      <Input
        label="Nome da ficha"
        value={name}
        maxLength={80}
        autoComplete="off"
        className="md:max-w-[300px]"
        inputClassName="max-md:text-[16px]"
        onChange={(event) => setName(event.target.value)}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-linhas`} className="text-caption text-fg-2">
          Exercícios, um por linha
        </label>
        <textarea
          ref={field}
          id={`${id}-linhas`}
          data-autofocus={focus ? '' : undefined}
          rows={4}
          value={text}
          maxLength={6000}
          spellCheck={false}
          aria-describedby={`${id}-resumo`}
          aria-invalid={missing && !lines.length ? true : undefined}
          placeholder={'Supino reto 4x8 60kg\nTríceps na corda 3x12 30kg 60s'}
          onChange={(event) => setText(event.target.value)}
          className={cn(fieldClass, 'min-h-[142px] resize-y py-2.5 text-[16px]! leading-[30px] caret-lume')}
        />
      </div>
      {ideas.length ? (
        <div role="group" aria-label="Exemplos de linha" className="flex flex-wrap gap-2">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => setText(text.trim() ? `${text.trimEnd()}\n${idea}` : idea)}
              className="min-h-11 cursor-pointer rounded-full border-0 bg-fill px-4 text-[13.5px] text-fg-2 inset-ring inset-ring-line hover:bg-fill-active hover:text-fg-1 focus-visible:shadow-focus!"
            >
              {idea}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <p
          id={`${id}-resumo`}
          role="status"
          className={cn(
            'm-0 min-w-[180px] flex-1 text-[13.5px] leading-normal',
            missing && !lines.length ? 'font-medium text-danger-fg' : 'text-fg-2',
          )}
        >
          {lines.length
            ? `${count(lines.length, 'exercício', 'exercícios')}, ${count(
                lines.reduce((sum, line) => sum + line.sets, 0),
                'série',
                'séries',
              )}`
            : missing
              ? '! Escreva pelo menos um exercício.'
              : 'Sem dizer nada, são 3 × 10 com 90 s de descanso.'}
        </p>
        <Button
          variant="outline"
          className="max-md:flex-1"
          onClick={() => onFields(draftFromLines(name.trim(), workspaceId, lines))}
        >
          Preencher por campos
        </Button>
        <Button type="submit" className="max-md:flex-1">
          Criar ficha
        </Button>
      </div>
    </form>
  )
}

/** Nenhuma ficha ainda: a barra vazia e as linhas para carregá-la. */
export function FirstWorkout({ space, ...props }: Omit<Props, 'ideas' | 'focus'> & { space?: string }) {
  return (
    <Pane
      aria-label="Primeira ficha"
      className="gap-5! overflow-hidden px-4! py-5! md:p-[28px]! min-[73.75rem]:col-span-2"
    >
      <div>
        <h2 className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[24px]">
          {space ? `Nenhuma ficha em ${space}` : 'Carregue a barra'}
        </h2>
        <p className="m-0 mt-1 text-[14.5px] leading-normal text-fg-2">
          Escreva como está no papel, ou cole a lista que o professor mandou.
        </p>
      </div>
      <LinesForm {...props} ideas={space ? undefined : IDEAS} />
    </Pane>
  )
}
