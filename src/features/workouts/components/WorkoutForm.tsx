import { type FormEvent, useState } from 'react'

import {
  Button,
  IconArrowDown,
  IconArrowUp,
  IconChevronUpDown,
  IconClose,
  IconPlus,
  Input,
  Select,
  Sheet,
} from '@/components/ui'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { same } from '@/lib/sync/merge'

import {
  draftOf,
  type ExerciseDraft,
  moveExercise,
  newExercise,
  readDraft,
  type WorkoutDraft,
  type WorkoutErrors,
} from '../draft'
import { useWorkoutMutations } from '../hooks'
import { MAX_EXERCISES } from '../lines'
import { type Workout } from '../types'

type Props = {
  workout?: Workout
  /** O que já foi escrito em linhas, para continuar pelos campos. */
  initial?: WorkoutDraft
  nextPosition: number
  onClose: () => void
}

/** Criar e editar ficha: nome, foco e exercícios em ordem. */
export function WorkoutForm({ workout, initial, nextPosition, onClose }: Props) {
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const { create, update, remove } = useWorkoutMutations()
  const [draft, setDraft] = useState<WorkoutDraft>(
    () => initial ?? draftOf(workout, workspace?.id ?? active[0]?.id ?? ''),
  )
  const [errors, setErrors] = useState<WorkoutErrors>({ byExercise: {} })
  const [open, setOpen] = useState<string | null>(null)
  const title = workout ? 'Editar ficha' : 'Nova ficha'

  const set = (patch: Partial<WorkoutDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const setExercise = (id: string, patch: Partial<ExerciseDraft>) =>
    set({ exercises: draft.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) })

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = readDraft(draft)
    if ('errors' in result) {
      setErrors(result.errors)
      setOpen(Object.keys(result.errors.byExercise)[0] ?? open)
      return
    }
    const { fields } = result
    if (workout) {
      const patch = Object.fromEntries(
        Object.entries(fields).filter(([key, value]) => !same(value, workout[key as keyof Workout])),
      )
      if (Object.keys(patch).length) update.mutate({ id: workout.id, patch })
    } else create.mutate({ id: crypto.randomUUID(), position: nextPosition, ...fields })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} label={title}>
      <form
        noValidate
        onSubmit={submit}
        className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto p-5 glass-strong md:rounded-widget"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="m-0 font-display text-widget">{title}</h2>
          <Button variant="icon" aria-label="Fechar" onClick={onClose}>
            <IconClose />
          </Button>
        </div>
        <Input
          label="Nome"
          placeholder="Treino A"
          value={draft.name}
          maxLength={80}
          error={errors.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <Input
          label="Foco (opcional)"
          placeholder="Peito e tríceps"
          value={draft.focus}
          maxLength={80}
          onChange={(e) => set({ focus: e.target.value })}
        />
        <Select
          label="Espaço"
          value={draft.workspaceId}
          onChange={(e) => set({ workspaceId: e.target.value })}
        >
          {active.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>

        <h3 className="m-0 mt-1 eyebrow">Exercícios</h3>
        {draft.exercises.length ? (
          <ol aria-label="Exercícios" className="m-0 flex list-none flex-col gap-2.5 p-0">
            {draft.exercises.map((exercise, index) => (
              <ExerciseFields
                key={exercise.id}
                exercise={exercise}
                number={index + 1}
                open={open === exercise.id}
                error={errors.byExercise[exercise.id]}
                first={index === 0}
                last={index === draft.exercises.length - 1}
                onToggle={() => setOpen(open === exercise.id ? null : exercise.id)}
                onChange={(patch) => setExercise(exercise.id, patch)}
                onMove={(delta) => set({ exercises: moveExercise(draft.exercises, exercise.id, delta) })}
                onRemove={() => set({ exercises: draft.exercises.filter((e) => e.id !== exercise.id) })}
              />
            ))}
          </ol>
        ) : null}
        {errors.exercises && !draft.exercises.length ? (
          <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
            ! {errors.exercises}
          </p>
        ) : null}
        <Button
          variant="outline"
          disabled={draft.exercises.length >= MAX_EXERCISES}
          onClick={() => {
            const exercise = newExercise()
            set({ exercises: [...draft.exercises, exercise] })
            setOpen(exercise.id)
          }}
        >
          <IconPlus size={16} />
          Adicionar exercício
        </Button>

        <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
          <Button type="submit" className="flex-1">
            {workout ? 'Salvar' : 'Criar ficha'}
          </Button>
          {workout ? (
            <Button
              variant="danger"
              onClick={() => {
                remove(workout)
                onClose()
              }}
            >
              Apagar
            </Button>
          ) : null}
        </div>
      </form>
    </Sheet>
  )
}

function ExerciseFields({
  exercise,
  number,
  open,
  error,
  first,
  last,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  exercise: ExerciseDraft
  number: number
  open: boolean
  error?: string
  first: boolean
  last: boolean
  onToggle: () => void
  onChange: (patch: Partial<ExerciseDraft>) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const name = exercise.name.trim() || `Exercício ${number}`
  const field = (key: 'sets' | 'reps' | 'kg' | 'rest', label: string) => (
    <Input
      label={label}
      inputMode={key === 'kg' ? 'decimal' : 'numeric'}
      autoComplete="off"
      placeholder={key === 'kg' ? 'Sem carga' : undefined}
      value={exercise[key]}
      onChange={(e) => onChange({ [key]: e.target.value })}
    />
  )
  return (
    <li className="flex flex-col rounded-card bg-fill inset-ring inset-ring-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 cursor-pointer items-center gap-3 rounded-card border-0 bg-transparent px-3.5 py-2 text-left text-fg-1 hover:bg-hover focus-visible:shadow-focus"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-medium">{name}</span>
          <span className="text-caption text-fg-3 tabular">
            {exercise.sets || '0'} × {exercise.reps || '0'}
            {exercise.kg.trim() ? ` · ${exercise.kg} kg` : ''} · {exercise.rest || '0'} s
          </span>
        </span>
        <IconChevronUpDown size={16} className="shrink-0 text-fg-3" />
      </button>
      {error ? (
        <p role="alert" className="m-0 px-3.5 pb-2.5 text-caption font-medium text-danger-fg">
          ! {error}
        </p>
      ) : null}
      {open ? (
        <div className="flex flex-col gap-3 border-t border-divider p-3.5">
          <Input
            label="Exercício"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- a pessoa acabou de pedir um exercício novo
            autoFocus={!exercise.name}
            placeholder="Supino inclinado"
            value={exercise.name}
            maxLength={120}
            onChange={(e) => onChange({ name: e.target.value })}
          />
          <Input
            label="Músculo (opcional)"
            value={exercise.muscle}
            maxLength={80}
            onChange={(e) => onChange({ muscle: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            {field('sets', 'Séries')}
            {field('reps', 'Repetições')}
            {field('kg', 'Carga (kg)')}
            {field('rest', 'Descanso (s)')}
          </div>
          <div className="flex gap-2">
            <Button
              variant="icon"
              size="sm"
              aria-label={`Subir ${name}`}
              disabled={first}
              onClick={() => onMove(-1)}
            >
              <IconArrowUp />
            </Button>
            <Button
              variant="icon"
              size="sm"
              aria-label={`Descer ${name}`}
              disabled={last}
              onClick={() => onMove(1)}
            >
              <IconArrowDown />
            </Button>
            <Button variant="danger" size="sm" className="ml-auto" onClick={onRemove}>
              Remover
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}
