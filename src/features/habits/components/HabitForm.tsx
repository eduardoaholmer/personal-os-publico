import { useState } from 'react'

import { Chip, FormSheet, Input, Segmented, Select } from '@/components/ui'
import { ReminderNotice } from '@/features/reminders'
import { useActiveWorkspaces } from '@/features/workspaces'
import { weekdayOf } from '@/lib/dates'

import { type HabitDraft, habitDraft, type HabitErrors, readHabit } from '../draft'
import { type HabitOverview, useHabitMutations } from '../hooks'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../labels'
import { weekOf } from '../logic'
import { type Habit } from '../types'

const KINDS = [
  { value: 'daily', label: 'Todo dia' },
  { value: 'days', label: 'Dias' },
  { value: 'week', label: 'Por semana' },
] as const

type Props = { habit: Habit; overview: HabitOverview; onClose: () => void }

/** Editar um hábito. Ele nasce de uma frase; aqui estão todos os campos. */
export function HabitForm({ habit, overview, onClose }: Props) {
  const { today, now, timeZone, weekStart } = overview
  const { active } = useActiveWorkspaces()
  const { update, remove } = useHabitMutations(today)
  const [draft, setDraft] = useState<HabitDraft>(() => habitDraft(habit))
  const [errors, setErrors] = useState<HabitErrors>({})
  const set = (patch: Partial<HabitDraft>) => setDraft((current) => ({ ...current, ...patch }))

  function submit() {
    const result = readHabit(draft)
    if ('errors' in result) return setErrors(result.errors)
    const { fields } = result
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([key, value]) => value !== habit[key as keyof Habit]),
    )
    if (Object.keys(patch).length) update.mutate({ id: habit.id, patch })
    onClose()
  }

  return (
    <FormSheet
      title="Editar hábito"
      submit="Salvar"
      onSubmit={submit}
      onDelete={() => {
        remove(habit)
        onClose()
      }}
      onClose={onClose}
    >
      <Input
        label="Nome"
        placeholder="Ler 20 minutos"
        value={draft.name}
        maxLength={80}
        error={errors.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <div className="flex flex-col items-start gap-2.5">
        <span className="text-caption text-fg-2">Frequência</span>
        <Segmented
          aria-label="Frequência"
          options={KINDS}
          value={draft.kind}
          onChange={(kind) => set({ kind })}
        />
        {draft.kind === 'days' ? (
          <div role="group" aria-label="Dias da semana" className="flex flex-wrap gap-1.5">
            {weekOf(today, weekStart)
              .map(weekdayOf)
              .map((day) => (
                <Chip
                  key={day}
                  pressed={draft.days.includes(day)}
                  aria-label={WEEKDAY_LONG[day]}
                  className="justify-center px-2.5"
                  onClick={() =>
                    set({
                      days: draft.days.includes(day)
                        ? draft.days.filter((d) => d !== day)
                        : [...draft.days, day],
                    })
                  }
                >
                  {WEEKDAY_SHORT[day]}
                </Chip>
              ))}
          </div>
        ) : null}
        {draft.kind === 'days' && errors.days && !draft.days.length ? (
          <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
            ! {errors.days}
          </p>
        ) : null}
        {draft.kind === 'week' ? (
          <Select
            label="Quantas vezes por semana"
            className="w-full"
            hint="Em qualquer dia. A sequência conta as semanas cumpridas."
            value={draft.times}
            onChange={(e) => set({ times: Number(e.target.value) })}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'vez' : 'vezes'}
              </option>
            ))}
          </Select>
        ) : null}
        <p className="m-0 text-caption text-fg-3">Mudar a frequência recalcula a sequência inteira.</p>
      </div>
      <Select
        label="Como marcar"
        value={draft.source}
        onChange={(e) => set({ source: e.target.value as Habit['source'] })}
      >
        <option value="manual">Eu marco</option>
        <option value="workouts">Sozinho, quando um treino termina</option>
      </Select>
      <Input
        label="Lembrete (opcional)"
        type="time"
        value={draft.remindAt}
        hint="Avisa só nos dias em que o hábito ainda falta."
        onChange={(e) => set({ remindAt: e.target.value })}
      />
      {draft.remindAt ? (
        <ReminderNotice when={{ day: today }} before={[0]} timeZone={timeZone} now={now} repeats />
      ) : null}
      <Select label="Espaço" value={draft.workspaceId} onChange={(e) => set({ workspaceId: e.target.value })}>
        {active.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </Select>
    </FormSheet>
  )
}
