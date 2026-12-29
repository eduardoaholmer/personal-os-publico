import { useEffect, useState } from 'react'

import { cn } from '@/lib/cn'

import { type SaveState } from '../hooks'

function ago(from: Date, now: number) {
  const s = Math.max(0, Math.round((now - from.getTime()) / 1000))
  if (s < 60) return `há ${s} s`
  const m = Math.round(s / 60)
  return m < 60 ? `há ${m} min` : 'há mais de 1 h'
}

/** Estado do autosave sempre em texto: Salvando…, Salvo · há N s, Salvo no aparelho, Não deu pra salvar. */
export function SaveStatus({
  state,
  savedAt,
  onRetry,
}: {
  state: SaveState
  savedAt: Date | null
  onRetry: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (state !== 'saved') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [state])

  if (state === 'idle') return null
  if (state === 'error')
    return (
      <span role="status" className="flex items-center gap-2 text-caption font-medium text-danger-fg">
        <span aria-hidden="true">!</span> Não deu pra salvar
        <button
          type="button"
          onClick={onRetry}
          className="min-h-9 cursor-pointer rounded-lg border-0 bg-transparent px-1.5 text-caption font-semibold text-link hover:bg-hover focus-visible:shadow-focus"
        >
          Tentar de novo
        </button>
      </span>
    )
  const text =
    state === 'saving'
      ? 'Salvando…'
      : state === 'local'
        ? 'Salvo no aparelho'
        : `Salvo · ${savedAt ? ago(savedAt, Math.max(now, savedAt.getTime())) : 'agora'}`
  return (
    <span
      role="status"
      className={cn(
        'flex items-center gap-1.5 text-caption tabular',
        state === 'saved' ? 'text-fg-2' : 'text-fg-3',
      )}
    >
      {state === 'saved' ? (
        <span aria-hidden="true" className="text-success">
          ✓
        </span>
      ) : null}
      {text}
    </span>
  )
}
