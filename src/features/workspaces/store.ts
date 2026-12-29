import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { type WorkspaceFilter } from './types'

type FilterState = {
  filter: WorkspaceFilter
  setFilter: (filter: WorkspaceFilter) => void
}

/** Filtro global por espaço. Fica salvo no aparelho e vale para todas as telas. */
export const useWorkspaceFilterStore = create<FilterState>()(
  persist(
    (set) => ({
      filter: 'all',
      setFilter: (filter) => set({ filter }),
    }),
    { name: 'personal-os:workspace-filter' },
  ),
)
