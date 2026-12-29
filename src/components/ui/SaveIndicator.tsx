import { IconCheck } from './icons'

/** "✓ Salvo", "Salvando…" ou "! Não salvou", ao pé do que se guarda sozinho. */
export function SaveIndicator({
  saving,
  failed,
  onRetry,
}: {
  saving: boolean
  failed: boolean
  onRetry: () => void
}) {
  if (saving) return <span className="text-fg-2">Salvando…</span>
  if (failed)
    return (
      <span className="flex items-center gap-2 font-medium text-danger-fg">
        <span>! Não salvou</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-1 text-caption font-semibold text-link focus-visible:shadow-focus"
        >
          Tentar de novo
        </button>
      </span>
    )
  return (
    <span className="flex items-center gap-1.5 text-fg-2">
      <IconCheck size={13} className="text-success" />
      Salvo
    </span>
  )
}
