import { type PointerEvent, useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

import { IconArrowRight } from './icons'

/** Quanto do caminho já vale como "sim". */
const ENOUGH = 0.82
const SETTLE_MS = 320

/** TalkBack toca com um ponteiro sem tamanho: conta como toque de leitor de tela, não como arrasto. */
const isVirtual = (event: PointerEvent) =>
  (event.width === 0 && event.height === 0) ||
  (event.width === 1 && event.height === 1 && event.pressure === 0 && event.pointerType === 'mouse')

/**
 * Deslizar para confirmar, para o que muda o dia (concluir uma aula, começar um treino).
 * Dedo e mouse arrastam; no teclado e no leitor de tela é um botão comum.
 */
export function SlideButton({
  children,
  onDone,
  className,
}: {
  children: string
  onDone: () => void
  className?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: number; x: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const sent = useRef(false)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const room = () => Math.max(1, (track.current?.clientWidth ?? 0) - 60)
  function place(x: number) {
    const at = Math.min(room(), Math.max(0, x))
    track.current?.style.setProperty('--x', `${at}px`)
    track.current?.style.setProperty('--p', String(at / room()))
    return at
  }
  const settle = (on: boolean) => track.current?.toggleAttribute('data-settle', on)

  function done() {
    if (sent.current) return
    sent.current = true
    settle(true)
    place(room())
    timer.current = window.setTimeout(() => {
      onDone()
      // Se a tela continuar aqui, o botão volta para ser usado de novo.
      timer.current = window.setTimeout(() => {
        sent.current = false
        place(0)
      }, SETTLE_MS)
    }, SETTLE_MS)
  }
  function release() {
    if (!drag.current) return
    const { x } = drag.current
    drag.current = null
    settle(true)
    if (x > room() * ENOUGH) done()
    else place(0)
  }

  return (
    <div
      ref={track}
      className={cn(
        // Começa do zero: o painel em volta usa o mesmo --x para se posicionar.
        'group/slide relative h-[60px] w-full touch-pan-y overflow-hidden rounded-full bg-fill inset-ring inset-ring-line-strong select-none [--p:0] [--x:0px]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[calc(60px+var(--x,0px))] rounded-full slide-fill group-data-settle/slide:transition-[width] group-data-settle/slide:duration-(--dur-panel) group-data-settle/slide:ease-glass"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid place-items-center pr-5 pl-[60px] text-[14.5px] font-medium opacity-[calc(1-var(--p,0)*1.6)]"
      >
        {children}
      </span>
      <button
        type="button"
        aria-label={children}
        onPointerDown={(event) => {
          if (sent.current || isVirtual(event)) return
          drag.current = { from: event.clientX, x: 0 }
          settle(false)
          event.currentTarget.dataset.touched = ''
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (drag.current) drag.current.x = place(event.clientX - drag.current.from)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={(event) => {
          // Clique de teclado e de leitor de tela não tem ponteiro por trás.
          if (event.detail === 0 || !('touched' in event.currentTarget.dataset)) done()
          delete event.currentTarget.dataset.touched
        }}
        className="absolute top-[5px] left-[5px] grid size-[50px] translate-x-(--x,0px) cursor-grab touch-none place-items-center rounded-full border-0 p-0 slide-knob group-data-settle/slide:transition-transform group-data-settle/slide:duration-(--dur-panel) group-data-settle/slide:ease-glass focus-visible:shadow-focus active:cursor-grabbing not-data-touched:motion-safe:animate-nudge"
      >
        <IconArrowRight size={20} />
      </button>
    </div>
  )
}
