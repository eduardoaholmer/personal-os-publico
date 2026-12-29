import { useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

import { type Toast, useToastStore } from './toast'

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss)
  const paused = useRef(false)

  useEffect(() => {
    let remaining = toast.duration
    let started = Date.now()
    let timer = window.setTimeout(() => dismiss(toast.id), remaining)
    const node = document.getElementById(`toast-${toast.id}`)
    // Pausa enquanto o ponteiro ou o foco estão no aviso, para dar tempo de "Desfazer".
    function pause() {
      if (paused.current) return
      paused.current = true
      window.clearTimeout(timer)
      remaining -= Date.now() - started
    }
    function resume() {
      if (!paused.current) return
      paused.current = false
      started = Date.now()
      timer = window.setTimeout(() => dismiss(toast.id), Math.max(remaining, 1500))
    }
    node?.addEventListener('pointerenter', pause)
    node?.addEventListener('pointerleave', resume)
    node?.addEventListener('focusin', pause)
    node?.addEventListener('focusout', resume)
    return () => {
      window.clearTimeout(timer)
      node?.removeEventListener('pointerenter', pause)
      node?.removeEventListener('pointerleave', resume)
      node?.removeEventListener('focusin', pause)
      node?.removeEventListener('focusout', resume)
    }
  }, [toast, dismiss])

  return (
    <div
      id={`toast-${toast.id}`}
      className="pointer-events-auto flex min-h-12 items-center gap-3 rounded-card py-1.5 pr-1.5 pl-4 text-ui text-fg-1 glass-strong"
    >
      {toast.tone === 'success' ? (
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-[13px] font-bold text-bg"
        >
          ✓
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className={toast.detail ? 'font-semibold' : undefined}>{toast.message}</span>
        {toast.detail ? <span className="text-fg-2"> · {toast.detail}</span> : null}
      </span>
      {toast.actions.map((action, index) => (
        <button
          key={action.label}
          type="button"
          className={cn(
            'min-h-11 shrink-0 cursor-pointer rounded-item border-0 px-3 text-ui font-semibold hover:bg-hover focus-visible:shadow-focus',
            index === 0 && toast.actions.length > 1 ? 'bg-fill-strong text-fg-1' : 'bg-transparent text-link',
          )}
          onClick={() => {
            action.onClick()
            dismiss(toast.id)
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  )
}

/** Região dos avisos. Fica acima da barra inferior no celular. */
export function Toaster({ className }: { className?: string }) {
  const toasts = useToastStore((s) => s.toasts)
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed inset-x-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-[440px] flex-col gap-2 md:bottom-6',
        className,
      )}
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}
