import { useState } from 'react'

import { FormSheet, Input, Select } from '@/components/ui'
import { useProjects } from '@/features/projects'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'

import { type GoalDraft, goalDraft, type GoalErrors, readCounts, readGoal } from '../draft'
import { useGoalMutations, useHabits } from '../hooks'
import { type Goal } from '../types'

type Props = { goal?: Goal; today: string; countsText?: string; onClose: () => void }

/** Criar e editar meta. O que ela conta é escolhido uma vez: outra fonte é outra meta. */
export function GoalForm({ goal, today, countsText, onClose }: Props) {
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const habits = useHabits().data ?? []
  const projects = useProjects().data ?? []
  const { create, update, remove } = useGoalMutations()
  const [draft, setDraft] = useState<GoalDraft>(() => goalDraft(goal, today))
  const [errors, setErrors] = useState<GoalErrors>({})
  const set = (patch: Partial<GoalDraft>) => setDraft((current) => ({ ...current, ...patch }))

  const inUse = (workspaceId: string) => active.some((w) => w.id === workspaceId)
  const habitOptions = habits.filter((h) => !h.deleted_at && inUse(h.workspace_id))
  const projectOptions = projects.filter((p) => !p.deleted_at && !p.archived_at && inUse(p.workspace_id))

  function submit() {
    const result = readGoal(draft)
    if ('errors' in result) return setErrors(result.errors)
    const { fields } = result
    if (goal) {
      const patch = Object.fromEntries(
        Object.entries(fields).filter(([key, value]) => value !== goal[key as keyof Goal]),
      )
      if (Object.keys(patch).length) update.mutate({ id: goal.id, patch })
    } else {
      const counts = readCounts(draft.counts)
      // A meta mora no espaço do que ela conta; a de treinos, no espaço aberto agora.
      const workspaceId =
        habitOptions.find((h) => h.id === counts.habit_id)?.workspace_id ??
        projectOptions.find((p) => p.id === counts.project_id)?.workspace_id ??
        workspace?.id ??
        active[0]?.id
      if (!workspaceId) return
      create.mutate({ id: crypto.randomUUID(), workspace_id: workspaceId, ...counts, ...fields })
    }
    onClose()
  }

  return (
    <FormSheet
      title={goal ? 'Editar meta' : 'Nova meta'}
      submit={goal ? 'Salvar' : 'Criar meta'}
      onSubmit={submit}
      onDelete={
        goal
          ? () => {
              remove(goal)
              onClose()
            }
          : undefined
      }
      onClose={onClose}
    >
      <Input
        label="Nome"
        placeholder="Ler 12 livros"
        value={draft.name}
        maxLength={80}
        error={errors.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      {goal ? (
        <p className="m-0 text-ui text-fg-2">{countsText}</p>
      ) : (
        <Select
          label="O que conta"
          hint="O andamento vem desses registros. Você não digita nada."
          value={draft.counts}
          onChange={(e) => set({ counts: e.target.value })}
        >
          <option value="workouts">Treinos terminados</option>
          {habitOptions.length ? (
            <optgroup label="Dias de um hábito">
              {habitOptions.map((h) => (
                <option key={h.id} value={`habit:${h.id}`}>
                  {h.name}
                </option>
              ))}
            </optgroup>
          ) : null}
          {projectOptions.length ? (
            <optgroup label="Tarefas concluídas de um projeto">
              {projectOptions.map((p) => (
                <option key={p.id} value={`project:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </Select>
      )}
      <Input
        label="Quantas vezes"
        inputMode="numeric"
        autoComplete="off"
        placeholder="12"
        value={draft.target}
        error={errors.target}
        onChange={(e) => set({ target: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Conta desde"
          type="date"
          value={draft.startsOn}
          error={errors.startsOn}
          onChange={(e) => set({ startsOn: e.target.value })}
        />
        <Input
          label="Até (opcional)"
          type="date"
          value={draft.endsOn}
          error={errors.endsOn}
          onChange={(e) => set({ endsOn: e.target.value })}
        />
      </div>
    </FormSheet>
  )
}
