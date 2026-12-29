import { useEffect, useMemo, useState } from 'react'

import { type Book, type OwnFood } from './types'

type Table = { createBook: (rows: OwnFood[]) => Book }
let table: Table | null = null
let loading: Promise<Table> | null = null

/** A tabela vem num arquivo à parte, guardado no aparelho junto com o app. */
function load() {
  loading ??= import('./book').then(
    (module) => (table = module),
    (error: unknown) => {
      loading = null
      throw error
    },
  )
  return loading
}

/** A tabela de alimentos com os da pessoa. Nulo enquanto carrega. */
export function useBook(own: OwnFood[]): { book: Book | null; failed: boolean; retry: () => void } {
  const [module, setModule] = useState(table)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (module) return
    let on = true
    load().then(
      (loaded) => on && setModule(loaded),
      () => on && setFailed(true),
    )
    return () => {
      on = false
    }
  }, [module, attempt])
  const book = useMemo(() => module?.createBook(own) ?? null, [module, own])
  return {
    book,
    failed: failed && !book,
    retry: () => {
      setFailed(false)
      setAttempt((n) => n + 1)
    },
  }
}
