import { useEffect } from 'react'
import { create } from 'zustand'

/** Quem precisa do pé da tela no celular (a formatação, numa nota aberta) pede; o menu dá o lugar. */
export const useBottomBarStore = create<{ taken: number }>()(() => ({ taken: 0 }))

export function useTakeBottomBar() {
  useEffect(() => {
    useBottomBarStore.setState(({ taken }) => ({ taken: taken + 1 }))
    return () => useBottomBarStore.setState(({ taken }) => ({ taken: taken - 1 }))
  }, [])
}
