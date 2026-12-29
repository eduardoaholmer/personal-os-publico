import { useTrashCount } from '../hooks'

/** Quantos itens esperam na lixeira, ao lado do nome dela no menu. */
export function TrashCount() {
  const count = useTrashCount()
  return count ? <span className="ml-auto text-fg-3 tabular">{count}</span> : null
}
