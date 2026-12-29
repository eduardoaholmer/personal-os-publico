import { create } from 'zustand'

/** Conflitos que a pessoa deixou para depois nesta sessão (a escolha continua pendente). */
type ConflictUiState = {
  later: string[]
  postpone: (id: string) => void
  review: () => void
}

export const useConflictUi = create<ConflictUiState>()((set) => ({
  later: [],
  postpone: (id) => set((state) => ({ later: [...state.later, id] })),
  review: () => set({ later: [] }),
}))
