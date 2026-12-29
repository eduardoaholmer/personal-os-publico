import { createContext, use } from 'react'

import { type Task } from '@/features/tasks'

import { type DayChip, type TimedItem } from './items'
import { type CalendarEvent } from './types'
import { type Span } from './week'

/** O que se arrasta. `inGrid`: já tem horário na grade, então o ponteiro guarda a distância até o topo. */
export type DragData = {
  inGrid?: boolean
  /** Pela borda de baixo: muda o fim, não o lugar. */
  resize?: boolean
} & ({ kind: 'task'; task: Task } | { kind: 'event'; event: CalendarEvent; occurrence: string })
export type DropData = { day: string; fromHour: number; node: () => HTMLElement | null }

/** Só se estica o que começa e acaba no mesmo dia da grade. */
export function resizeDataOf(item: TimedItem): DragData | null {
  if (item.kind !== 'event' || item.endsAt - item.startsAt !== (item.end - item.start) * 60_000) return null
  return { kind: 'event', event: item.event, occurrence: item.occurrence, resize: true }
}

/** Google e marcos não se movem daqui; tarefa concluída também não. */
export function dragDataOf(item: TimedItem | DayChip): DragData | null {
  const inGrid = 'startsAt' in item
  if (item.kind === 'task') return item.done ? null : { kind: 'task', task: item.task, inGrid }
  if (item.kind === 'event' && inGrid)
    return { kind: 'event', event: item.event, occurrence: item.occurrence, inGrid }
  return null
}

/** Onde o item arrastado vai cair: a coluna do dia desenha a marca. */
export type DropPreview = Span & { day: string; label: string }

export const DropPreviewContext = createContext<DropPreview | null>(null)

export const useDropPreview = (day: string): DropPreview | null => {
  const preview = use(DropPreviewContext)
  return preview?.day === day ? preview : null
}
