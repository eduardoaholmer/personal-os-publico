import { useRef, useState } from 'react'

import { toast } from '@/components/ui'
import { useMilestoneMutations } from '@/features/projects'
import { useTaskMutations } from '@/features/tasks'
import { localDateKey } from '@/lib/dates'

import { type Review } from './hooks'
import { inLine, type Pending } from './logic'
import { count, toDay } from './words'

/** Duas decisões seguidas da mesma coisa são um toque duplo, não duas decisões. */
const TWICE_MS = 700

export type Landed = { day: string; keys: string[]; at: number }

/**
 * A fila de decisões: primeiro o que atrasou; depois, se a pessoa quiser, o que não tem data. Cada
 * decisão muda o próprio registro e tem "Desfazer".
 */
export function useDecide(review: Review) {
  const { timeZone, today, waiting } = review
  const tasks = useTaskMutations()
  const milestones = useMilestoneMutations()
  const [front, setFront] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<string[]>([])
  const [stage, setStage] = useState<'late' | 'undated' | 'stopped'>('late')
  /** O dia que acabou de receber algo, para ele se mostrar. */
  const [landed, setLanded] = useState<Landed | null>(null)
  const last = useRef({ key: '', at: 0 })

  const fitting = stage === 'undated' && waiting.undated.length > 0
  const queue = inLine(fitting ? waiting.undated : waiting.late, front, skipped)

  /** Verdadeiro uma vez por decisão. */
  function claim(item: Pending): boolean {
    const now = Date.now()
    if (last.current.key === item.key && now - last.current.at < TWICE_MS) return false
    last.current = { key: item.key, at: now }
    return true
  }

  function put(items: Pending[], day: string | null) {
    const now = new Date()
    const undoTasks = tasks.reschedule(
      items.flatMap((item) => (item.kind === 'task' ? [item.task] : [])),
      day,
      timeZone,
      { silent: true, now },
    )
    const moved = items.flatMap((item) => (item.kind === 'milestone' ? [item.milestone] : []))
    for (const { id } of moved) milestones.update.mutate({ id, patch: { due_on: day } })
    setLanded(day ? { day, keys: items.map((item) => item.key), at: now.getTime() } : null)
    const where = day ? `para ${toDay(day, localDateKey(now, timeZone))}` : ''
    toast({
      message: !day
        ? 'Ficou sem data.'
        : items.length === 1
          ? `Passou ${where}.`
          : `${count(items.length, 'passou', 'passaram')} ${where}.`,
      action: {
        label: 'Desfazer',
        onClick: () => {
          undoTasks()
          for (const { id, due_on } of moved) milestones.update.mutate({ id, patch: { due_on } })
          last.current = { key: '', at: 0 }
          setLanded(null)
        },
      },
    })
  }

  return {
    queue,
    /** Encaixando as que não têm data: sem cobrança. */
    fitting,
    /** Quantas sem data ainda podem ser oferecidas quando as atrasadas acabam. */
    offer: stage === 'late' ? waiting.undated.length : 0,
    landed,
    pass(item: Pending, day: string) {
      if (day < today || !claim(item)) return false
      put([item], day)
      return true
    },
    passAll: (day: string) => put(queue, day),
    release(item: Pending) {
      if (claim(item)) put([item], null)
    },
    done(item: Pending) {
      if (!claim(item)) return
      if (item.kind === 'task') tasks.complete(item.task, timeZone, { message: 'Concluída hoje.' })
      else milestones.finish(item.milestone, review.openTasksOf(item.milestone.id))
    },
    remove(item: Pending) {
      if (!claim(item)) return
      if (item.kind === 'task') tasks.remove(item.task)
      else milestones.remove(item.milestone)
    },
    skip(item: Pending) {
      setFront(null)
      setSkipped((list) => [...list.filter((key) => key !== item.key), item.key])
    },
    pull: (item: Pending) => setFront(item.key),
    fit: () => setStage('undated'),
    stop: () => setStage('stopped'),
  }
}

export type Decide = ReturnType<typeof useDecide>
