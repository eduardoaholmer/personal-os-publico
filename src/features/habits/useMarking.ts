import { useState } from 'react'

import { toast } from '@/components/ui'

import { type HabitOverview, type HabitView, useHabitMarks } from './hooks'
import { dayWords } from './labels'
import { streakOf, unitWord } from './logic'

/** Qual corda acabou de crescer: `null` é o dia completo, com todas. `n` muda a cada vez. */
export type Shine = { habit: string | null; n: number }

/** Marcar um dia com a resposta na tela: a corda acende, e um dia que passou oferece "Desfazer". */
export function useMarking({ asked, today, weekStart }: HabitOverview) {
  const mark = useHabitMarks()
  const [shine, setShine] = useState<Shine>({ habit: '', n: 0 })

  function toggle(habit: HabitView, day: string) {
    const on = !habit.done.has(day)
    mark(habit, day, today, on)
    if (!on) setShine(({ n }) => ({ habit: '', n }))
    else {
      const last =
        day === today &&
        asked.some((h) => h.id === habit.id) &&
        asked.every((h) => h.id === habit.id || h.done.has(today))
      setShine(({ n }) => ({ habit: last ? null : habit.id, n: n + 1 }))
    }
    if (day === today) return

    const done = new Set(habit.done)
    if (on) done.add(day)
    else done.delete(day)
    const before = streakOf(habit, today, weekStart).current
    const { current: after, unit } = streakOf({ ...habit, done }, today, weekStart)
    const mended = after > before + 1
    toast({
      message: !on ? 'Dia desmarcado' : mended ? 'Corda emendada' : 'Dia marcado',
      detail: mended
        ? `${habit.name}, de ${before} para ${after} ${unitWord(after, unit)}`
        : `${habit.name}, ${dayWords(day, today)}`,
      action: { label: 'Desfazer', onClick: () => mark(habit, day, today, !on) },
    })
  }

  return { shine, toggle }
}
