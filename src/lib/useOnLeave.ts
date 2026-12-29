import { useEffect, useRef } from 'react'

/** Fechar o painel (Esc, voltar) no meio da frase também guarda o que foi escrito. */
export function useOnLeave(save: () => void) {
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })
  useEffect(() => () => latest.current(), [])
}
