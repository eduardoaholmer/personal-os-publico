import {
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { clockText, spanText } from '@/lib/duration'

import { type DragData, type DropData, type DropPreview, DropPreviewContext } from '../drag'
import { TASK_MINUTES } from '../items'
import { minutesAt, STEP_MINUTES } from '../move'
import { useMoves } from '../useMoves'

const titleOf = (data: DragData) => (data.kind === 'task' ? data.task.title : data.event.title)

function minutesOf(data: DragData): number {
  if (data.kind === 'task') return TASK_MINUTES
  const { starts_at: from, ends_at: to } = data.event
  return from && to ? (Date.parse(to) - Date.parse(from)) / 60_000 : 60
}

/** Os avisos da biblioteca vêm em inglês; quem fala aqui é o aviso com "Desfazer". */
const QUIET = {
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
  screenReaderInstructions: { draggable: 'Para mudar o horário pelo teclado, abra o item.' },
}

/** A página só rola perto do topo e do pé: pegar algo na bandeja não faz a grade fugir. */
const EDGES = { threshold: { x: 0, y: 0.12 }, acceleration: 8 }

/** Onde o ponteiro está e o que ele segura. */
type Held = {
  /** A coluna do item que se estica: ele não muda de dia. */
  column: HTMLElement | null
  /** Início dele em minutos, para o fim não passar por cima. */
  start: number
}

/**
 * Arrastar para a grade e esticar pela borda, com mouse ou toque longo. Quem usa teclado muda o
 * horário no cartão do item, então aqui não há sensor de teclado.
 */
export function CalendarDnd({
  today,
  timeZone,
  onDrag,
  children,
}: {
  today: string
  timeZone: string
  /** Começou a arrastar: fecha o que estiver por cima. */
  onDrag?: () => void
  children: ReactNode
}) {
  const moves = useMoves(today, timeZone)
  const [dragging, setDragging] = useState<DragData | null>(null)
  const [preview, setPreview] = useState<DropPreview | null>(null)
  /** Altura do ponteiro na tela e distância dele até a borda agarrada do item. */
  const pointerY = useRef(0)
  const grab = useRef(0)
  const held = useRef<Held>({ column: null, start: 0 })
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  )

  useEffect(() => {
    const onMouse = (event: MouseEvent) => (pointerY.current = event.clientY)
    const onTouch = (event: TouchEvent) => (pointerY.current = event.touches[0]?.clientY ?? pointerY.current)
    window.addEventListener('mousemove', onMouse, { capture: true, passive: true })
    window.addEventListener('touchmove', onTouch, { capture: true, passive: true })
    return () => {
      window.removeEventListener('mousemove', onMouse, { capture: true })
      window.removeEventListener('touchmove', onTouch, { capture: true })
    }
  }, [])

  function previewFor(event: DragMoveEvent | DragOverEvent | DragEndEvent): DropPreview | null {
    const data = event.active.data.current as DragData | undefined
    if (!data) return null
    if (data.resize) {
      const { column, start } = held.current
      if (!column) return null
      const y = pointerY.current - grab.current - column.getBoundingClientRect().top
      const end = Math.max(start + STEP_MINUTES, minutesAt(y, Number(column.dataset.from)))
      return { day: column.dataset.column ?? '', start, end, label: spanText(end - start) }
    }
    const drop = event.over?.data.current as DropData | undefined
    const column = drop?.node()
    if (!drop || !column) return null
    // A coluna continua por baixo do cabeçalho e de "Para encaixar": só vale a parte à vista.
    const grid = column.closest('[data-grid]')
    const top = grid?.querySelector('[data-grid-head]')?.getBoundingClientRect().bottom
    const bottom = grid?.querySelector('[data-grid-tray]')?.getBoundingClientRect().top
    if (pointerY.current < (top ?? 0) || pointerY.current > (bottom ?? Infinity)) return null
    const start = minutesAt(
      pointerY.current - grab.current - column.getBoundingClientRect().top,
      drop.fromHour,
    )
    return { day: drop.day, start, end: start + minutesOf(data), label: clockText(start) }
  }

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    const data = active.data.current as DragData | undefined
    if (!data) return
    onDrag?.()
    const y =
      activatorEvent instanceof MouseEvent
        ? activatorEvent.clientY
        : ((activatorEvent as TouchEvent).touches?.[0]?.clientY ?? 0)
    pointerY.current = y
    const target = activatorEvent.target instanceof Element ? activatorEvent.target : null
    const block = target?.closest<HTMLElement>('[data-start]')
    const box = block?.getBoundingClientRect()
    // Esticar conta do fim do item; mover, do começo. Fora da grade, cai onde o ponteiro está.
    grab.current = box ? (data.resize ? y - box.bottom : data.inGrid ? y - box.top : 0) : 0
    held.current = {
      column: target?.closest<HTMLElement>('[data-column]') ?? null,
      start: Number(block?.dataset.start ?? 0),
    }
    setDragging(data)
  }

  function onDragMove(event: DragMoveEvent | DragOverEvent) {
    const next = previewFor(event)
    setPreview((current) =>
      next && current?.day === next.day && current.start === next.start && current.end === next.end
        ? current
        : next,
    )
  }

  function stop() {
    setDragging(null)
    setPreview(null)
  }

  function onDragEnd(event: DragEndEvent) {
    const target = previewFor(event)
    const data = event.active.data.current as DragData | undefined
    stop()
    if (!target || !data) return
    if (data.kind === 'task') moves.moveTask(data.task, target.day, target.start)
    else if (data.resize) moves.resizeEvent(data.event, data.occurrence, target.day, target.end)
    else moves.moveEvent(data.event, data.occurrence, target.day, target.start)
  }

  const resizing = dragging?.resize === true
  useEffect(() => {
    if (!dragging) return
    document.documentElement.style.cursor = resizing ? 'ns-resize' : 'grabbing'
    return () => {
      document.documentElement.style.cursor = ''
    }
  }, [dragging, resizing])

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={QUIET}
      autoScroll={EDGES}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      // O dia só chega atualizado aqui: no onDragMove, `over` ainda é o do passo anterior.
      onDragOver={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={stop}
    >
      <DropPreviewContext value={preview}>{children}</DropPreviewContext>
      <DragOverlay dropAnimation={null}>
        {dragging && !resizing ? (
          <div className="w-fit max-w-64 truncate rounded-control bg-pin-hover px-3.5 py-2.5 text-[14px] font-medium inset-ring inset-ring-line-strong">
            {preview ? <span className="text-blue-soft tabular">{preview.label} </span> : null}
            {titleOf(dragging)}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
