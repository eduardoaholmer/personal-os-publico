import { createContext, type CSSProperties, use } from 'react'

import { type Task } from '@/features/tasks'

import { type Clock, type DayWindow } from './free'
import { type DayChip, type TimedItem } from './items'

/** O que toda peça da agenda precisa saber e fazer, sem passar de mão em mão. */
export type Board = {
  clock: Clock
  window: DayWindow
  timeZone: string
  /** A cor do espaço, em CSS. O Google não tem espaço: cinza. */
  paint: (workspaceId: string | null) => string
  open: (item: TimedItem | DayChip) => void
  openTask: (task: Task) => void
  toggle: (task: Task, done: boolean) => void
  /** Abre o cartão de evento novo neste horário. */
  create: (day: string, minutes: number) => void
  focusDay: (day: string) => void
}

export const BoardContext = createContext<Board | null>(null)

export function useBoard(): Board {
  const board = use(BoardContext)
  if (!board) throw new Error('useBoard precisa estar dentro do Calendário')
  return board
}

/** A cor do item em `--c`, para as peças da agenda pintarem com ela. */
export const paintOf = (color: string) => ({ '--c': color }) as CSSProperties
